-- songs: every added, changed or removed song leaves an audit_log row (OpenProject #4326).
--
-- The other core tables (profiles, lessons, assignments, lesson_songs) have had this since the baseline;
-- 'song' was in the audit_entity enum all along, unused. Same shape as tr_audit_lessons: the whole row on
-- insert and delete, only the changed columns (old and new) on update.
--
--   * updated_at and search_vector follow the other columns, so they are left out, and an update that
--     moved nothing else writes no row;
--   * the app removes a song by setting deleted_at: that is recorded as 'deleted', with the title, because
--     an update alone would keep only the date.
--
-- Safe to re-run.

create or replace function public.tr_audit_songs()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_derived constant text[] := array['updated_at', 'search_vector'];
  v_old jsonb;
  v_new jsonb;
  v_action public.audit_action;
  v_changes jsonb;
begin
  if tg_op = 'INSERT' then
    v_action := 'created';
    v_changes := to_jsonb(new) - v_derived;
  elsif tg_op = 'DELETE' then
    v_action := 'deleted';
    v_changes := to_jsonb(old) - v_derived;
  else
    v_old := to_jsonb(old) - v_derived;
    v_new := to_jsonb(new) - v_derived;
    if v_old = v_new then
      return null;
    end if;
    v_changes := jsonb_build_object(
      'old', jsonb_strip_nulls(public.jsonb_diff(v_old, v_new)),
      'new', jsonb_strip_nulls(public.jsonb_diff(v_new, v_old))
    );
    if old.deleted_at is null and new.deleted_at is not null then
      v_action := 'deleted';
      v_changes := v_changes || jsonb_build_object('title', new.title);
    else
      v_action := 'updated';
    end if;
  end if;

  insert into public.audit_log (entity_type, entity_id, actor_id, action, changes)
  values ('song', coalesce(new.id, old.id), public.audit_actor_id(), v_action, v_changes);

  -- AFTER trigger: the return value is ignored.
  return null;
end;
$$;

comment on function public.tr_audit_songs() is
  'Audit trigger of public.songs: writes audit_log rows with entity_type song.';

revoke execute on function public.tr_audit_songs() from public, anon, authenticated;

drop trigger if exists tr_songs_audit on public.songs;
create trigger tr_songs_audit
  after insert or update or delete on public.songs
  for each row execute function public.tr_audit_songs();
