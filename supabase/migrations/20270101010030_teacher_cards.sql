-- What a student sees of a teacher: a card with name, e-mail, colour and whether
-- the account still teaches.
--
-- Lessons, homework and courses show the teacher's name next to them. The view
-- gives those screens exactly the columns they show, for the same teachers as
-- the policy profiles_select_own_teacher (20261224154640): a teacher of one of
-- the caller's lessons, or one the caller works with now. The caller's own card
-- and, for an admin, every card are there too, because the same queries serve
-- teachers and admins. Demo accounts stay apart as the restrictive policies of
-- profiles keep them.
--
-- Parents keep public.child_teacher_names(), which returns id and name.
--
-- The view runs with its owner's rights, so its WHERE is the access rule:
-- security_barrier keeps a caller's own filter from running before it, and
-- SELECT is the only privilege given out.
--
-- First of two steps. The screens move to the view; once that code is live the
-- policy profiles_select_own_teacher has no reader left and can be dropped.
-- Additive and idempotent: running code does not know the view.

create or replace view public.teacher_cards
with (security_barrier = true, security_invoker = false) as
select p.id, p.full_name, p.email, p.avatar_color,
       p.is_active and p.deleted_at is null and (p.is_teacher or p.is_admin) as is_teaching
  from public.profiles p
 where
   -- API keys: the server reads for the key's owner and limits the rows itself.
   coalesce((select auth.jwt()) ->> 'role' = 'service_role', false)
   or (
     (
       p.user_id = (select auth.uid())
       or (select public.is_admin())
       or exists (
         select 1 from public.lessons l
          where l.teacher_id = p.id
            and l.student_id = (select public.current_profile_id())
            and l.deleted_at is null
       )
       or exists (
         select 1 from public.teacher_student_links k
          where k.teacher_id = p.id
            and k.student_id = (select public.current_profile_id())
            and k.ended_at is null
       )
     )
     -- demo_people_only and hide_demo_profiles of public.profiles
     and (not (select public.is_demo_account()) or p.is_development
          or p.user_id = (select auth.uid()))
     and (not p.is_development or (select public.is_development_viewer()))
   );

comment on view public.teacher_cards is
  'Name, e-mail and colour of the teachers the caller may see, and whether the account still '
  'teaches (is_teaching): teachers of their lessons or current collaborations, themselves, all for an admin. Read teachers through this view, not through '
  'public.profiles, wherever a student can be the caller.';

revoke all on public.teacher_cards from public, anon, authenticated, service_role;
grant select on public.teacher_cards to authenticated, service_role;
