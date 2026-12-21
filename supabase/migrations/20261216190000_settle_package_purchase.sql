-- 2026-12-16 · A package payment is recorded in one transaction.
--
-- The app used to mark the sale `paid` and credit its lessons in two separate
-- requests. When the second one failed, the student had paid and had no
-- lessons, and nothing retried it. This function does both or neither, and it
-- credits a sale already `paid` whose credit is missing.
--
-- Two more payments that used to be lost:
--  - "Wpłata" on a sale with an issued invoice puts the invoice back to
--    `pending` in the same transaction: inFakt must still hear that it is paid,
--    and the daily sync looks for exactly that status. A sale that has
--    infakt_invoice_id is never issued again, whatever its invoice_status.
--  - money that arrives in inFakt for a withdrawn sale (`cancelled`) makes the
--    sale paid. Only inFakt can do that; "Wpłata" on a withdrawn sale is refused.
--
-- outcome: settled · already_paid · reinstated (was withdrawn) · not_found · not_awaiting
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

-- Only the server records payments: the billing tables have no write policy either.
revoke all on function public.settle_package_purchase(uuid, text, timestamptz, uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.settle_package_purchase(uuid, text, timestamptz, uuid, uuid)
  to service_role;
