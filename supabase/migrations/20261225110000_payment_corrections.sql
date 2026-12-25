-- 2026-12-25 · A recorded payment can be taken back or refunded (OpenProject #1487).
--
-- Taking back ("Cofnij wpłatę") is for a click on the wrong sale: the sale awaits payment again and its credit
-- is gone, as if it was never recorded. A refund ("Zwrot") keeps the history: the sale becomes `refunded` and
-- the lessons still left leave the balance as a `refund` entry. Lessons already held stay paid.
alter table public.package_purchases
  add column if not exists refunded_at timestamptz,
  add column if not exists refunded_cents integer;

alter table public.package_purchases drop constraint if exists package_purchases_status_check;
alter table public.package_purchases
  add constraint package_purchases_status_check
  check (status = any (array['pending', 'paid', 'cancelled', 'refunded']));

alter table public.package_purchases drop constraint if exists package_purchases_paid_at_check;
alter table public.package_purchases
  add constraint package_purchases_paid_at_check
  check ((status = any (array['paid', 'refunded'])) = (paid_at is not null));

alter table public.package_purchases drop constraint if exists package_purchases_refund_check;
alter table public.package_purchases
  add constraint package_purchases_refund_check check (
    (status = 'refunded') = (refunded_at is not null)
    and (status = 'refunded') = (refunded_cents is not null)
    and (refunded_cents is null or refunded_cents between 0 and amount_cents)
  );

comment on column public.package_purchases.refunded_cents is
  'Money given back for the lessons not held, in grosze: the price split evenly over the lessons sold.';

create unique index if not exists lesson_credit_entries_refund_once_idx
  on public.lesson_credit_entries (purchase_id) where reason = 'refund';

-- outcome: undone · not_found · not_paid · has_invoice (inFakt knows about the payment, so it stays)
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
  where e.purchase_id = v_sale.id and e.reason = 'purchase';
  update public.package_purchases pp
  set status = 'pending', paid_at = null, payment_method = null
  where pp.id = v_sale.id;

  return query select v_sale.student_id, 'undone'::text;
end;
$$;

-- outcome: refunded · not_found · not_paid · nothing_left (every lesson was held)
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
  -- A lesson confirmed at this very moment does not wait here: the balance may then end one below zero,
  -- which is what it says, a lesson held after the money went back. "Popraw saldo" settles it.
  perform 1 from public.package_purchases pp
  where pp.teacher_id = v_sale.teacher_id and pp.student_id = v_sale.student_id
  order by pp.id
  for update;
  select * into v_sale from public.package_purchases pp where pp.id = p_purchase_id;

  if v_sale.status <> 'paid' then
    return query select null::uuid, 'not_paid'::text;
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

-- Recording a payment, as in 20261216190000, except that a refunded sale stays refunded: inFakt keeps saying
-- "paid" until the teacher corrects the invoice there.
create or replace function public.settle_package_purchase(
  p_purchase_id uuid,
  p_method text,
  p_paid_at timestamptz,
  p_actor_id uuid default null,
  p_teacher_id uuid default null
)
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
  where pp.id = p_purchase_id
    and (p_teacher_id is null or pp.teacher_id = p_teacher_id)
  for update;

  if not found then
    return query select null::uuid, 'not_found'::text;
    return;
  end if;
  if v_sale.status = 'cancelled' and p_method <> 'infakt' then
    return query select null::uuid, 'not_awaiting'::text;
    return;
  end if;
  if v_sale.status = 'refunded' then
    return query select v_sale.student_id, 'already_paid'::text;
    return;
  end if;

  if v_sale.status <> 'paid' then
    update public.package_purchases pp
    set status = 'paid',
        paid_at = p_paid_at,
        payment_method = p_method,
        invoice_status = case
          when p_method <> 'infakt'
            and pp.infakt_invoice_id is not null
            and pp.invoice_status = 'issued' then 'pending'
          else pp.invoice_status
        end
    where pp.id = v_sale.id;
  end if;

  insert into public.lesson_credit_entries
    (teacher_id, student_id, delta, reason, purchase_id, created_by)
  values
    (v_sale.teacher_id, v_sale.student_id, v_sale.lesson_count, 'purchase', v_sale.id, p_actor_id)
  on conflict (purchase_id) where reason = 'purchase' do nothing;

  return query select v_sale.student_id, case v_sale.status
    when 'paid' then 'already_paid'
    when 'cancelled' then 'reinstated'
    else 'settled'
  end;
end;
$$;

-- Only the server writes to the billing tables.
revoke all on function public.undo_package_payment(uuid, uuid) from public, anon, authenticated;
revoke all on function public.refund_package_purchase(uuid, uuid, uuid) from public, anon, authenticated;
revoke all on function public.settle_package_purchase(uuid, text, timestamptz, uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.undo_package_payment(uuid, uuid) to service_role;
grant execute on function public.refund_package_purchase(uuid, uuid, uuid) to service_role;
grant execute on function public.settle_package_purchase(uuid, text, timestamptz, uuid, uuid)
  to service_role;
