-- profiles: a teacher reads only the profiles they have a reason to read (OpenProject #1477).
--
-- profiles_select_staff let every teacher read every profile. It now covers, for a teacher:
--   * a student they have a teacher_student_links row with, active OR ended. Past links count for reading, so
--     names on old lessons, assignments and finance rows do not go blank. Everything that asks "is this my
--     student now" (teacher_teaches_student, may_teach_student, the teacher_students view) still wants an
--     active link and is unchanged;
--   * the parent of such a student (profiles.parent_id of the student points to the parent's profile);
--   * a shadow student being inserted in this very transaction (see the policy below).
-- An admin still reads every profile. The other SELECT policies stay as they are: your own profile, a
-- student's own teacher, a parent's child, and the restrictive demo-cohort rule.
--
-- profiles_insert_staff: a teacher may no longer set parent_id on the student they insert. With the rule
-- above, pointing parent_id at any profile would have made that profile readable. Parents are linked by server
-- code with the service role (app/actions/parent-link.ts, Cal.com intake). Admins are not limited.
--
-- One new function, one new index, two policies replaced under the same names. Safe to re-run.

-- The two existing indexes on this table cover active links only.
create index if not exists ix_teacher_student_links_pair
  on public.teacher_student_links (teacher_id, student_id);

-- DEFINER: it reads teacher_student_links and profiles itself; as the caller it would re-enter this policy.
-- p_is_being_added comes from the policy, which has the row's columns: during INSERT ... RETURNING the new row
-- is not yet visible to a query, so the function could not look it up.
create or replace function public.staff_may_read_profile(p_profile_id uuid, p_is_being_added boolean)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select exists (
    select 1
      from public.profiles me
     where me.user_id = (select auth.uid())
       and me.is_teacher
       and (
         p_is_being_added
         or exists (
           select 1 from public.teacher_student_links k
            where k.teacher_id = me.id and k.student_id = p_profile_id
         )
         or exists (
           select 1
             from public.profiles child
             join public.teacher_student_links k on k.student_id = child.id
            where child.parent_id = p_profile_id and k.teacher_id = me.id
         )
       )
  );
$$;

comment on function public.staff_may_read_profile(uuid, boolean) is
  'True when the caller is a teacher and the profile is a student they teach or taught (teacher_student_links, active or ended), the parent of one, or (p_is_being_added) a shadow student inserted in the current transaction. Used by the profiles_select_staff policy.';

revoke execute on function public.staff_may_read_profile(uuid, boolean) from public, anon;
grant execute on function public.staff_may_read_profile(uuid, boolean) to authenticated, service_role;

-- The second argument keeps INSERT ... RETURNING working for code deployed before this migration (POST
-- /api/users did .insert().select()). RETURNING applies this policy to the new row before the AFTER INSERT
-- trigger trg_profiles_link_creating_teacher makes the link. created_at defaults to now(), the start of the
-- transaction, so the comparison holds only inside the inserting transaction, not in any later request.
-- Drop it (pass false, then remove the parameter) in a later migration, once no deployed code inserts a
-- profile with RETURNING as a teacher.
drop policy if exists profiles_select_staff on public.profiles;
create policy profiles_select_staff on public.profiles
  for select to authenticated
  using (
    (select public.is_admin())
    or public.staff_may_read_profile(
      id,
      is_shadow and is_student and user_id is null and created_at = transaction_timestamp()
    )
  );

-- As in 20260727130000, plus parent_id.
drop policy if exists profiles_insert_staff on public.profiles;
create policy profiles_insert_staff on public.profiles
  for insert to authenticated
  with check (
    (select public.is_admin())
    or ((select public.is_teacher())
        and user_id is null          -- shadow profile only (claimed at signup)
        and is_student = true
        and is_admin = false
        and is_teacher = false
        and parent_id is null)
  );
