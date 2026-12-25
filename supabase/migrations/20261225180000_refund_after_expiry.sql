-- 2026-12-25 · A refund never pays for lessons of another package that has already expired (OpenProject #4187).
--
-- Expired lessons leave the balance in the daily job, at about 7:00. A refund before that counted them as lessons
-- left of the refunded package. The function is the one of 20261225160000 with that one step added.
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

  -- Lessons of another package that expired today are still on the balance until the daily job runs.
  perform public.apply_package_expiry(
    v_sale.teacher_id, v_sale.student_id, (now() at time zone 'Europe/Warsaw')::date
  );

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

revoke all on function public.refund_package_purchase(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.refund_package_purchase(uuid, uuid, uuid) to service_role;
