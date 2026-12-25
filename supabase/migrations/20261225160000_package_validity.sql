-- 2026-12-25 · A package can have a validity period (OpenProject #4187).
--
-- The price list says for how many days a package is valid (null: no limit). The number is copied into the sale,
-- and the payment sets the last day the package can be used. After that day the lessons left of it leave the
-- balance as one `expiry` entry. A lesson uses the package that expires first; packages without a limit and
-- credits added by hand are used last. The teacher can move the last day, or lift it, and the entry follows.
alter table public.lesson_packages
  add column if not exists valid_days integer;
alter table public.lesson_packages drop constraint if exists lesson_packages_valid_days_check;
alter table public.lesson_packages
  add constraint lesson_packages_valid_days_check check (valid_days between 1 and 1095);

alter table public.package_purchases
  add column if not exists valid_days integer,
  add column if not exists expires_on date;
alter table public.package_purchases drop constraint if exists package_purchases_valid_days_check;
alter table public.package_purchases
  add constraint package_purchases_valid_days_check check (valid_days between 1 and 1095);

comment on column public.package_purchases.expires_on is
  'Last day (Warsaw) the package can be used. Set when it is paid, from valid_days; null: no limit.';

alter table public.lesson_credit_entries drop constraint if exists lesson_credit_entries_reason_check;
alter table public.lesson_credit_entries
  add constraint lesson_credit_entries_reason_check
  check (reason = any (array['purchase', 'lesson', 'manual', 'refund', 'expiry']));
alter table public.lesson_credit_entries drop constraint if exists lesson_credit_entries_source_check;
alter table public.lesson_credit_entries
  add constraint lesson_credit_entries_source_check check (
    (reason <> all (array['purchase', 'expiry']) or purchase_id is not null)
    and (reason <> 'lesson' or lesson_id is not null)
  );
create unique index if not exists lesson_credit_entries_expiry_once_idx
  on public.lesson_credit_entries (purchase_id) where reason = 'expiry';
create index if not exists package_purchases_expires_on_idx
  on public.package_purchases (expires_on) where status = 'paid' and expires_on is not null;

create or replace function public.start_package_validity()
returns trigger
language plpgsql
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if new.status = 'pending' then
    new.expires_on := null;
  elsif new.status = 'paid' and new.expires_on is null and new.valid_days is not null then
    new.expires_on := (new.paid_at at time zone 'Europe/Warsaw')::date + new.valid_days;
  end if;
  return new;
end;
$$;
revoke all on function public.start_package_validity() from public, anon, authenticated;

drop trigger if exists trg_package_purchases_validity on public.package_purchases;
create trigger trg_package_purchases_validity
  before insert or update of status on public.package_purchases
  for each row execute function public.start_package_validity();

-- What is left of each package of one student and teacher on the day after its last day, by replaying the history
-- in order: a payment first covers lessons already held, a lesson takes from the package that expires first, a
-- refund from its own package, and what is left of a package after its last day expires. Reads only. With a day
-- in the future it says what will expire by then if no more lessons are held.
create or replace function public.package_expiry_amounts(p_teacher_id uuid, p_student_id uuid, p_today date)
returns table (sale_id uuid, lessons integer)
language plpgsql
stable
security invoker
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_event record;
  v_amount integer;
  v_take integer;
  v_i integer;
  v_debt integer := 0;
  -- One element per payment or credit added by hand.
  v_sales uuid[] := '{}';
  v_left integer[] := '{}';
  v_last_days date[] := '{}';
begin
  for v_event in
    select h.happened_at, h.step, h.kind, h.amount, h.sale_id, h.last_day
    from (
      select pp.paid_at as happened_at, 1 as step, 'add' as kind, e.delta as amount, pp.id as sale_id,
             case when pp.status = 'paid' then pp.expires_on end as last_day
      from public.lesson_credit_entries e
      join public.package_purchases pp on pp.id = e.purchase_id
      where e.reason = 'purchase' and e.teacher_id = p_teacher_id and e.student_id = p_student_id
      union all
      select e.created_at, case when e.delta > 0 then 1 else 2 end,
             case when e.delta > 0 then 'add' else 'use' end, abs(e.delta), null::uuid, null::date
      from public.lesson_credit_entries e
      where e.reason = 'manual' and e.teacher_id = p_teacher_id and e.student_id = p_student_id
      union all
      select l.scheduled_at, 2, 'use', -e.delta, null::uuid, null::date
      from public.lesson_credit_entries e
      join public.lessons l on l.id = e.lesson_id
      where e.reason = 'lesson' and e.teacher_id = p_teacher_id and e.student_id = p_student_id
      union all
      select e.created_at, 2, 'use', -e.delta, e.purchase_id, null::date
      from public.lesson_credit_entries e
      where e.reason = 'refund' and e.teacher_id = p_teacher_id and e.student_id = p_student_id
      union all
      select (pp.expires_on + 1)::timestamp at time zone 'Europe/Warsaw', 0, 'expire', 0, pp.id, pp.expires_on
      from public.package_purchases pp
      where pp.teacher_id = p_teacher_id and pp.student_id = p_student_id
        and pp.status = 'paid' and pp.expires_on < p_today
    ) h
    order by h.happened_at, h.step, h.sale_id
  loop
    if v_event.kind = 'add' then
      v_take := least(v_debt, v_event.amount);
      v_debt := v_debt - v_take;
      v_sales := v_sales || v_event.sale_id;
      v_left := v_left || (v_event.amount - v_take);
      v_last_days := v_last_days || v_event.last_day;

    elsif v_event.kind = 'use' then
      v_amount := v_event.amount;
      while v_amount > 0 loop
        select i into v_i
        from generate_subscripts(v_left, 1) i
        where v_left[i] > 0
        order by coalesce(v_sales[i] = v_event.sale_id, false) desc, v_last_days[i] nulls last, i
        limit 1;
        if v_i is null then
          v_debt := v_debt + v_amount;
          exit;
        end if;
        v_take := least(v_amount, v_left[v_i]);
        v_left[v_i] := v_left[v_i] - v_take;
        v_amount := v_amount - v_take;
      end loop;

    else
      v_i := array_position(v_sales, v_event.sale_id);
      if v_i is not null and v_left[v_i] > 0 then
        sale_id := v_event.sale_id;
        lessons := v_left[v_i];
        return next;
        v_left[v_i] := 0;
      end if;
    end if;
  end loop;
end;
$$;

-- Bring the `expiry` entries of one student and teacher in line with those amounts. The result depends only on
-- what is stored, so it may run any number of times: a lesson confirmed after the package expired, but held
-- before, gives its credit back on the next run.
create or replace function public.apply_package_expiry(p_teacher_id uuid, p_student_id uuid, p_today date)
returns void
language plpgsql
security invoker
set search_path = pg_catalog, public, pg_temp
as $$
begin
  -- Every sale of this pair, in one order, as in refund_package_purchase.
  perform 1 from public.package_purchases pp
  where pp.teacher_id = p_teacher_id and pp.student_id = p_student_id
  order by pp.id
  for update;

  delete from public.lesson_credit_entries e
  using public.package_purchases pp
  where e.reason = 'expiry' and e.purchase_id = pp.id
    and pp.teacher_id = p_teacher_id and pp.student_id = p_student_id
    and pp.status = 'paid'
    and not exists (
      select 1 from public.package_expiry_amounts(p_teacher_id, p_student_id, p_today) x where x.sale_id = pp.id
    );

  insert into public.lesson_credit_entries (teacher_id, student_id, delta, reason, purchase_id)
  select p_teacher_id, p_student_id, -x.lessons, 'expiry', x.sale_id
  from public.package_expiry_amounts(p_teacher_id, p_student_id, p_today) x
  on conflict (purchase_id) where reason = 'expiry'
  do update set delta = excluded.delta
  where public.lesson_credit_entries.delta <> excluded.delta;
end;
$$;

-- The daily run, over every account with an expired package: a lesson confirmed late, a refund or a payment taken
-- back can change what was left of a package long after its last day.
create or replace function public.apply_due_package_expiries(p_today date)
returns integer
language plpgsql
security invoker
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_pair record;
  v_count integer := 0;
begin
  for v_pair in
    select distinct pp.teacher_id, pp.student_id
    from public.package_purchases pp
    where pp.status = 'paid' and pp.expires_on < p_today
    order by 1, 2
  loop
    perform public.apply_package_expiry(v_pair.teacher_id, v_pair.student_id, p_today);
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

-- outcome: changed · not_found · not_paid · before_payment
create or replace function public.set_package_expiry(
  p_purchase_id uuid,
  p_teacher_id uuid,
  p_expires_on date,
  p_today date
)
returns table (settled_student_id uuid, outcome text)
language plpgsql
security invoker
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_sale public.package_purchases%rowtype;
begin
  select * into v_sale from public.package_purchases pp
  where pp.id = p_purchase_id and pp.teacher_id = p_teacher_id;
  if not found then
    return query select null::uuid, 'not_found'::text;
    return;
  end if;

  perform 1 from public.package_purchases pp
  where pp.teacher_id = v_sale.teacher_id and pp.student_id = v_sale.student_id
  order by pp.id
  for update;
  select * into v_sale from public.package_purchases pp where pp.id = p_purchase_id;

  if v_sale.status <> 'paid' then
    return query select null::uuid, 'not_paid'::text;
    return;
  end if;
  if p_expires_on < (v_sale.paid_at at time zone 'Europe/Warsaw')::date then
    return query select null::uuid, 'before_payment'::text;
    return;
  end if;
  update public.package_purchases pp set expires_on = p_expires_on where pp.id = v_sale.id;
  perform public.apply_package_expiry(p_teacher_id, v_sale.student_id, p_today);
  return query select v_sale.student_id, 'changed'::text;
end;
$$;

-- Taking a payment back, as in 20261225110000, takes the expiry entry with it.
create or replace function public.undo_package_payment(p_purchase_id uuid, p_teacher_id uuid)
returns table (settled_student_id uuid, outcome text)
language plpgsql
security invoker
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_sale public.package_purchases%rowtype;
begin
  select * into v_sale
  from public.package_purchases pp
  where pp.id = p_purchase_id and pp.teacher_id = p_teacher_id
  for update;

  if not found then
    return query select null::uuid, 'not_found'::text;
    return;
  end if;
  if v_sale.status <> 'paid' then
    return query select null::uuid, 'not_paid'::text;
    return;
  end if;
  if v_sale.infakt_invoice_id is not null or v_sale.payment_method = 'infakt' then
    return query select null::uuid, 'has_invoice'::text;
    return;
  end if;

  delete from public.lesson_credit_entries e
  where e.purchase_id = v_sale.id and e.reason = any (array['purchase', 'expiry']);
  update public.package_purchases pp
  set status = 'pending', paid_at = null, payment_method = null
  where pp.id = v_sale.id;

  return query select v_sale.student_id, 'undone'::text;
end;
$$;

-- A refund, as in 20261225110000, except that an expired package has nothing to give back: the teacher moves its
-- last day first. outcome: refunded · not_found · not_paid · expired · nothing_left
create or replace function public.refund_package_purchase(
  p_purchase_id uuid,
  p_teacher_id uuid,
  p_actor_id uuid
)
returns table (settled_student_id uuid, outcome text)
language plpgsql
security invoker
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_sale public.package_purchases%rowtype;
  v_lessons integer;
begin
  select * into v_sale
  from public.package_purchases pp
  where pp.id = p_purchase_id and pp.teacher_id = p_teacher_id;

  if not found then
    return query select null::uuid, 'not_found'::text;
    return;
  end if;

  -- Every sale of this pair, in one order: two refunds at once must not both count the same lessons.
  perform 1 from public.package_purchases pp
  where pp.teacher_id = v_sale.teacher_id and pp.student_id = v_sale.student_id
  order by pp.id
  for update;
  select * into v_sale from public.package_purchases pp where pp.id = p_purchase_id;

  if v_sale.status <> 'paid' then
    return query select null::uuid, 'not_paid'::text;
    return;
  end if;

  if v_sale.expires_on < (now() at time zone 'Europe/Warsaw')::date then
    return query select null::uuid, 'expired'::text;
    return;
  end if;

  select least(v_sale.lesson_count, coalesce(sum(e.delta), 0))::integer into v_lessons
  from public.lesson_credit_entries e
  where e.teacher_id = v_sale.teacher_id and e.student_id = v_sale.student_id;
  if v_lessons <= 0 then
    return query select null::uuid, 'nothing_left'::text;
    return;
  end if;

  insert into public.lesson_credit_entries
    (teacher_id, student_id, delta, reason, purchase_id, created_by)
  values
    (v_sale.teacher_id, v_sale.student_id, -v_lessons, 'refund', v_sale.id, p_actor_id);
  update public.package_purchases pp
  set status = 'refunded',
      refunded_at = now(),
      refunded_cents = round(v_sale.amount_cents::numeric * v_lessons / v_sale.lesson_count)
  where pp.id = v_sale.id;

  return query select v_sale.student_id, 'refunded'::text;
end;
$$;

-- Only the server writes to the billing tables.
revoke all on function public.package_expiry_amounts(uuid, uuid, date) from public, anon, authenticated;
revoke all on function public.apply_package_expiry(uuid, uuid, date) from public, anon, authenticated;
revoke all on function public.apply_due_package_expiries(date) from public, anon, authenticated;
revoke all on function public.set_package_expiry(uuid, uuid, date, date) from public, anon, authenticated;
revoke all on function public.undo_package_payment(uuid, uuid) from public, anon, authenticated;
revoke all on function public.refund_package_purchase(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.package_expiry_amounts(uuid, uuid, date) to service_role;
grant execute on function public.apply_package_expiry(uuid, uuid, date) to service_role;
grant execute on function public.apply_due_package_expiries(date) to service_role;
grant execute on function public.set_package_expiry(uuid, uuid, date, date) to service_role;
grant execute on function public.undo_package_payment(uuid, uuid) to service_role;
grant execute on function public.refund_package_purchase(uuid, uuid, uuid) to service_role;
