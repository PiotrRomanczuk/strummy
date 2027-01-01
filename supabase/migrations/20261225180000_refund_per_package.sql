-- 2026-12-25 · A refund gives back what is left of that package (OpenProject #4187).
--
-- Until now a refund counted the lessons left on the whole balance of a student and teacher. With two packages a
-- used-up one could be refunded at its own price with lessons of the other, and before the daily job had run also
-- with lessons that had expired.
--
-- The history was already replayed package by package to find what expires (20261225160000). That replay moves here
-- unchanged but for two things: it also says what remains of each package, and a refunded package keeps its place
-- in the order of use, so a refund does not move lessons already held to another package.
create or replace function public.package_lessons_left(p_teacher_id uuid, p_student_id uuid, p_today date)
returns table (sale_id uuid, expired integer, remaining integer)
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
  v_expired integer[] := '{}';
begin
  for v_event in
    select h.happened_at, h.step, h.kind, h.amount, h.sale_id, h.last_day
    from (
      select pp.paid_at as happened_at, 1 as step, 'add' as kind, e.delta as amount, pp.id as sale_id,
             pp.expires_on as last_day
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
      v_expired := v_expired || 0;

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
      if v_i is not null then
        v_expired[v_i] := v_left[v_i];
        v_left[v_i] := 0;
      end if;
    end if;
  end loop;

  return query
    select s.id, s.gone, s.kept
    from unnest(v_sales, v_expired, v_left) as s(id, gone, kept)
    where s.id is not null;
end;
$$;

-- What expired of each package, for the daily job, the notice and the family's page.
create or replace function public.package_expiry_amounts(p_teacher_id uuid, p_student_id uuid, p_today date)
returns table (sale_id uuid, lessons integer)
language sql
stable
security invoker
set search_path = pg_catalog, public, pg_temp
as $$
  select x.sale_id, x.expired
  from public.package_lessons_left(p_teacher_id, p_student_id, p_today) x
  where x.expired > 0;
$$;

-- The refund of 20261225160000, with the lessons left of this package instead of the whole balance.
-- outcome: refunded · not_found · not_paid · expired · nothing_left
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

  select x.remaining into v_lessons
  from public.package_lessons_left(
    v_sale.teacher_id, v_sale.student_id, (now() at time zone 'Europe/Warsaw')::date
  ) x
  where x.sale_id = v_sale.id;
  if coalesce(v_lessons, 0) <= 0 then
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

-- Only the server calls these.
revoke all on function public.package_lessons_left(uuid, uuid, date) from public, anon, authenticated;
revoke all on function public.package_expiry_amounts(uuid, uuid, date) from public, anon, authenticated;
revoke all on function public.refund_package_purchase(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.package_lessons_left(uuid, uuid, date) to service_role;
grant execute on function public.package_expiry_amounts(uuid, uuid, date) to service_role;
grant execute on function public.refund_package_purchase(uuid, uuid, uuid) to service_role;
