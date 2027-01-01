-- A private note is written only by a caller who may write that student's notes, and only for a row that is
-- actually saved.
--
-- Writers put the text in profiles.notes; trg_profiles_move_private_notes moves it into student_private_notes
-- before the row is stored (20261116150000, 20261122100000). The rule of that move is now:
--
--   who    An admin; a teacher of the student (an active teacher_student_links row, the same rule as reading the
--          note: student_private_notes_select_staff); a teacher adding a new student, whom
--          trg_profiles_link_creating_teacher links to them in the same statement. Server code (the service role,
--          or a session without a JWT: migrations, seeds, the auth server) writes as before. Anyone else: 42501.
--   which  A row that is being added or updated. An INSERT for a profile that is already stored adds no row, so
--          it moves no note. If it becomes an UPDATE (on conflict do update), the text goes along and is moved by
--          that UPDATE.
--
-- The move stays in the BEFORE trigger: in an AFTER trigger the text would already be in the stored row, in what
-- the statement returns and in the audit log.
--
-- Additive: one function replaced under the same name, the trigger is unchanged. Safe to re-run.

create or replace function public.profiles_move_private_notes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- Server code: the service role, or a session without a token.
  v_is_server boolean := auth.jwt() is null or coalesce(auth.jwt() ->> 'role', '') = 'service_role';
begin
  if new.notes is null then
    return new;
  end if;

  if not (
    v_is_server
    or public.is_admin()
    or (
      public.is_teacher()
      and (
        public.teacher_teaches_student(public.current_profile_id(), new.id)
        or (tg_op = 'INSERT' and not exists (select 1 from public.profiles p where p.id = new.id))
      )
    )
  ) then
    raise exception 'profiles: only an admin or the student''s teacher can write this note'
      using errcode = '42501';
  end if;

  if tg_op = 'INSERT' then
    -- Locked, so that a stored row cannot be deleted before this INSERT is settled.
    perform 1 from public.profiles p where p.id = new.id for update;
    if found then
      return new;
    end if;
  end if;

  if btrim(new.notes) = '' then
    delete from public.student_private_notes where profile_id = new.id;
  else
    insert into public.student_private_notes (profile_id, notes)
    values (new.id, new.notes)
    on conflict (profile_id) do update
      set notes = excluded.notes, updated_at = now();
  end if;

  new.notes := null;
  return new;
end;
$$;

revoke all on function public.profiles_move_private_notes() from public, anon, authenticated;
