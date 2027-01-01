-- 2026-12-31. Lesson notes are saved while they are typed, so one sitting is many
-- updates of `lessons`. Each left its own row (two full snapshots) in
-- lesson_history, and the lesson page, which reads the last ten rows, showed
-- nothing but notes.
--
-- Now an update of the notes alone extends the lesson's latest history row when
-- that row is also about the notes alone, by the same person, touched less than
-- 30 minutes ago: `previous_data` stays the text before the sitting, `new_data`
-- becomes the text after it. Every other change is recorded as before.
--
-- Only the UPDATE branch is new against 20261208090100.

create or replace function public.track_lesson_changes()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare
    change_type_value text;
    previous_data_value jsonb;
    new_data_value jsonb;
    actor uuid;
    -- What differs between two saves of the notes.
    note_keys constant text[] := array['notes', 'updated_at'];
begin
    if tg_op = 'INSERT' then
        change_type_value := 'created';
        previous_data_value := null;
        new_data_value := to_jsonb(new);

    elsif tg_op = 'UPDATE' then
        if old.status is distinct from new.status then
            if new.status = 'CANCELLED' then change_type_value := 'cancelled';
            elsif new.status = 'COMPLETED' then change_type_value := 'completed';
            else change_type_value := 'status_changed';
            end if;
        elsif old.scheduled_at is distinct from new.scheduled_at then
            change_type_value := 'rescheduled';
        else
            change_type_value := 'updated';
        end if;
        previous_data_value := to_jsonb(old);
        new_data_value := to_jsonb(new);

        if old.notes is distinct from new.notes
           and previous_data_value - note_keys = new_data_value - note_keys then
            actor := coalesce(public.current_profile_id(), new.teacher_id);
            update lesson_history h
               set new_data = new_data_value, changed_at = now()
             where h.id = (
                     select latest.id from lesson_history latest
                      where latest.lesson_id = new.id
                      order by latest.changed_at desc, latest.created_at desc
                      limit 1
                   )
               and h.changed_by = actor
               and h.change_type = 'updated'
               and h.changed_at > now() - interval '30 minutes'
               and h.previous_data - note_keys = h.new_data - note_keys;
            if found then
                return new;
            end if;
        end if;

    elsif tg_op = 'DELETE' then
        -- AFTER DELETE: the lesson row is already gone so the FK on
        -- lesson_history.lesson_id would fail. Best-effort: log and continue.
        begin
            insert into lesson_history (lesson_id, changed_by, change_type, previous_data, new_data, changed_at)
            values (old.id, coalesce(public.current_profile_id(), old.teacher_id), 'deleted', to_jsonb(old), to_jsonb(old), now());
        exception when others then
            raise warning 'track_lesson_changes DELETE audit skipped for lesson %: %', old.id, sqlerrm;
        end;
        return old;
    end if;

    insert into lesson_history (lesson_id, changed_by, change_type, previous_data, new_data, changed_at)
    values (new.id, coalesce(public.current_profile_id(), new.teacher_id), change_type_value, previous_data_value, new_data_value, now());

    return new;
end;
$function$;

revoke all on function public.track_lesson_changes() from public, anon, authenticated;
