-- 2026-12-25 · billing_customers is read with the same row scope as the other billing tables.
--
-- A row is visible to its owner, an admin, a teacher with an active link to that person, and a teacher who
-- sold a package that person pays for (a parent paying for a child has no link of their own). The app reads it
-- in one place, to know whether a payer already has invoice details (getBuyerState).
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
          from public.package_purchases pp
          where pp.payer_id = billing_customers.profile_id
            and pp.teacher_id = (select public.current_profile_id())
        )
      )
    )
  );
