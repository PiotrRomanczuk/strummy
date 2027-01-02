-- A student opens the address of a course they were not given (OpenProject #2886).
--
-- The read policies answer the same for a course that does not exist and for one
-- the student was not given, so the page could only say "not found". This
-- function tells the two apart, and nothing more: yes or no for one id. The
-- title, the text and the author stay behind the read policies, which are not
-- touched. A draft and a deleted course answer false, like an unknown id.
--
-- Signed-in accounts with a profile only. Additive and idempotent.

create or replace function public.theory_course_is_published(p_course_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.current_profile_id() is not null
    and exists (
      select 1
      from public.theoretical_courses c
      where c.id = p_course_id
        and c.is_published
        and c.deleted_at is null
    );
$$;

comment on function public.theory_course_is_published(uuid) is
  'Whether a published course with this id exists; lets the course page tell "not given to you" from "not found".';

revoke all on function public.theory_course_is_published(uuid) from public, anon;
grant execute on function public.theory_course_is_published(uuid) to authenticated;
