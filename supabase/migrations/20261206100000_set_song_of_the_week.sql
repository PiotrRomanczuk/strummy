-- Changing the song of the week is two writes: retire the active row, insert the new one. Done from the app as two
-- requests, a failed insert left students with no song at all (OpenProject #2671). One function = one transaction.
--
-- SECURITY INVOKER: the admin-only RLS policies on song_of_the_week stay the boundary. A non-admin's update touches
-- no row and the insert is refused, so nothing changes.

create or replace function public.set_song_of_the_week(
  p_song_id uuid,
  p_teacher_message text default null,
  p_active_until date default null
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_id uuid;
begin
  update public.song_of_the_week set is_active = false where is_active;

  insert into public.song_of_the_week (song_id, selected_by, teacher_message, active_until)
  values (p_song_id, public.current_profile_id(), p_teacher_message, p_active_until)
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.set_song_of_the_week(uuid, text, date) from public, anon;
grant execute on function public.set_song_of_the_week(uuid, text, date) to authenticated, service_role;
