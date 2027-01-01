-- 2027-01-01. Deleting a lesson no longer tries to write a lesson_history row.
--
-- lesson_history belongs to its lesson: the foreign key is ON DELETE CASCADE, so
-- the history goes with the row. The AFTER DELETE branch of
-- track_lesson_changes() therefore could never store anything; it only left one
-- warning per deleted lesson in the Postgres log. The deletion itself is kept in
-- audit_log, with the whole lesson row (tr_audit_lessons), and stays there.
--
-- The trigger now fires on insert and update only, and the function has no
-- DELETE branch. The rest of the body is unchanged against 20261231230010.
-- Additive for the running code. Safe to re-run.

create or replace trigger trigger_track_lesson_changes
  after insert or update on public.lessons
  for each row execute function public.track_lesson_changes();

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
    end if;

    insert into lesson_history (lesson_id, changed_by, change_type, previous_data, new_data, changed_at)
    values (new.id, coalesce(public.current_profile_id(), new.teacher_id), change_type_value, previous_data_value, new_data_value, now());

    return new;
end;
$function$;

revoke all on function public.track_lesson_changes() from public, anon, authenticated;
