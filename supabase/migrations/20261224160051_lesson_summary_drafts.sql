-- Drafts of the post-lesson message get a table of their own.
--
-- The message a teacher writes (or has generated) after a lesson is a draft
-- until it is sent. Its place is here, readable and writable by the lesson's
-- teacher and admins only; lessons.summary receives the text when it is sent.
--
-- Expand only: lessons.summary and its rows are not changed, so the code
-- running before this file keeps working. Texts that were not sent, or were
-- changed after they were sent, are copied here with the date they were
-- written; the app reads the newer of the two. A later release removes the
-- drafts from the old column.
--
-- Erasure: anonymize_account rewrites the profile's address as its last step on
-- the profile; the trigger below then deletes the drafts written to that
-- student, in the same transaction.
--
-- Additive and idempotent: safe to re-run.

create table if not exists public.lesson_summary_drafts (
  lesson_id  uuid primary key references public.lessons (id) on delete cascade,
  body       text not null check (char_length(body) between 1 and 20000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.lesson_summary_drafts is
  'The post-lesson message before it is sent: one per lesson, staff only. Sending copies it to lessons.summary and deletes the row.';

drop trigger if exists trg_lesson_summary_drafts_set_updated_at on public.lesson_summary_drafts;
create trigger trg_lesson_summary_drafts_set_updated_at
  before update on public.lesson_summary_drafts
  for each row execute function public.set_updated_at();

alter table public.lesson_summary_drafts enable row level security;

revoke all on public.lesson_summary_drafts from public, anon, authenticated;
grant select, insert, update, delete on public.lesson_summary_drafts to authenticated;
grant all on public.lesson_summary_drafts to service_role;

drop policy if exists lesson_summary_drafts_select_manager on public.lesson_summary_drafts;
create policy lesson_summary_drafts_select_manager on public.lesson_summary_drafts
  for select to authenticated
  using (public.can_manage_lesson(lesson_id));

drop policy if exists lesson_summary_drafts_insert_manager on public.lesson_summary_drafts;
create policy lesson_summary_drafts_insert_manager on public.lesson_summary_drafts
  for insert to authenticated
  with check (public.can_manage_lesson(lesson_id));

drop policy if exists lesson_summary_drafts_update_manager on public.lesson_summary_drafts;
create policy lesson_summary_drafts_update_manager on public.lesson_summary_drafts
  for update to authenticated
  using (public.can_manage_lesson(lesson_id))
  with check (public.can_manage_lesson(lesson_id));

drop policy if exists lesson_summary_drafts_delete_manager on public.lesson_summary_drafts;
create policy lesson_summary_drafts_delete_manager on public.lesson_summary_drafts
  for delete to authenticated
  using (public.can_manage_lesson(lesson_id));

insert into public.lesson_summary_drafts (lesson_id, body, created_at, updated_at)
select id, left(btrim(summary, E' \t\r\n'), 20000),
       coalesce(summary_generated_at, updated_at), coalesce(summary_generated_at, updated_at)
  from public.lessons l
 where deleted_at is null
   and btrim(summary, E' \t\r\n') <> ''
   and (summary_sent_at is null or summary_generated_at > summary_sent_at)
   and not exists (
     select 1 from public.profiles p
      where p.id = l.student_id and public.is_anonymized_profile_email(p.email::text)
   )
on conflict (lesson_id) do nothing;

create or replace function public.tr_drop_summary_drafts_of_anonymized_student()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
begin
  -- Tested here and not in the trigger's WHEN: a WHEN runs with the rights of
  -- whoever updates the profile, and they may not execute this function.
  if public.is_anonymized_profile_email(new.email::text) then
    delete from public.lesson_summary_drafts d
     using public.lessons l
     where l.id = d.lesson_id and l.student_id = new.id;
  end if;
  return null;
end;
$function$;

comment on function public.tr_drop_summary_drafts_of_anonymized_student() is
  'Deletes the unsent post-lesson messages written to a student whose profile was anonymised.';

revoke all on function public.tr_drop_summary_drafts_of_anonymized_student() from public, anon, authenticated;

drop trigger if exists tr_profiles_drop_summary_drafts on public.profiles;
create trigger tr_profiles_drop_summary_drafts
  after update of email on public.profiles
  for each row
  when (new.email is distinct from old.email)
  execute function public.tr_drop_summary_drafts_of_anonymized_student();
