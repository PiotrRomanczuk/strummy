-- 2026-12-25 · A teacher sees whether a student's parent already has invoice details (OpenProject #2133).
--
-- The linked parent pays for a child, so their row must be readable before the first sale too: until then the
-- "Dane do faktury" form would come back right after it was saved. The rest is as in 20261225090000.
drop policy if exists billing_customers_select on public.billing_customers;
create policy billing_customers_select on public.billing_customers
  for select
  to authenticated
  using (
    (select public.is_admin())
    or profile_id = (select public.current_profile_id())
    or (
      (select public.is_teacher())
      and (
        public.teacher_teaches_student((select public.current_profile_id()), profile_id)
        or exists (
          select 1
          from public.profiles child
          where child.parent_id = billing_customers.profile_id
            and public.teacher_teaches_student((select public.current_profile_id()), child.id)
        )
        or exists (
          select 1
          from public.package_purchases pp
          where pp.payer_id = billing_customers.profile_id
            and pp.teacher_id = (select public.current_profile_id())
        )
      )
    )
  );
