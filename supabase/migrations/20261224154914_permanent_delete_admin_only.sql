-- Permanent deletion of lessons and homework is reserved for administrators.
--
-- The app archives instead: "delete" on a lesson or on homework sets deleted_at
-- and keeps the row with its history. The delete policies now say the same.
-- The service role (maintenance, test cleanup) is not subject to them.
--
-- Additive: two policies, dropped and created again under the same names.

drop policy if exists lessons_delete_teacher on public.lessons;

create policy lessons_delete_teacher on public.lessons
  for delete to authenticated
  using ((select public.is_admin()));

comment on policy lessons_delete_teacher on public.lessons is
  'Administrators only; the app archives a lesson (deleted_at) instead.';

drop policy if exists assignments_delete_teacher on public.assignments;

create policy assignments_delete_teacher on public.assignments
  for delete to authenticated
  using ((select public.is_admin()));

comment on policy assignments_delete_teacher on public.assignments is
  'Administrators only; the app archives homework (deleted_at) instead.';
