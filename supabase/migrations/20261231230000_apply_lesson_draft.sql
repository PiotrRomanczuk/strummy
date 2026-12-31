-- apply_lesson_draft: writes an approved transcript draft into its lesson in one transaction
-- (OpenProject #3152, #2099).
--
-- The app wrote the lesson, its songs, the homework and the skills in separate requests, after it had
-- marked the draft as applied. Now everything is written or nothing is: when any step fails the draft
-- stays 'ready' and can be applied again. The row lock on the transcript lets one of two calls through.
--
-- A note the draft leaves empty does not touch the note already stored on the song or the skill.
--
-- p_draft is LessonDraftApplySchema (schemas/LessonDraftApplySchema.ts) as the app validated it, with
-- the ids of the checklist items filled in. Runs with the caller's rights and only for the service role:
-- the app checks first that the caller may change the lesson (managedLessonClient).
--
-- Safe to re-run. Additive: code that does not call it works as before.

create or replace function public.apply_lesson_draft(p_lesson_id uuid, p_draft jsonb)
returns jsonb
language plpgsql
set search_path = pg_catalog, public, pg_temp
as $$
declare
  c_blank constant text := E' \t\r\n';
  v_lesson public.lessons%rowtype;
  v_notes text := nullif(btrim(p_draft ->> 'notes', c_blank), '');
  v_item jsonb;
  v_song_id uuid;
  v_new_songs integer := 0;
  v_homework jsonb := nullif(p_draft -> 'assignment', 'null'::jsonb);
  v_assignment_id uuid;
begin
  select * into v_lesson
    from public.lessons
   where id = p_lesson_id and deleted_at is null
     for update;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;

  update public.lesson_transcripts
     set draft_status = 'applied', draft_applied_at = now()
   where lesson_id = p_lesson_id and draft_status = 'ready';
  if not found then
    return jsonb_build_object('outcome', 'not_ready');
  end if;

  -- Notes go below the teacher's own; a title only fills an empty one. A missed lesson that an admin
  -- counted (absence_billable) keeps its status. Nothing to change = no write, so no history row.
  if v_notes is not null then
    v_lesson.notes := concat_ws(E'\n\n', nullif(btrim(v_lesson.notes, c_blank), ''), v_notes);
  end if;
  if nullif(btrim(v_lesson.title, c_blank), '') is null and nullif(p_draft ->> 'lessonTitle', '') is not null then
    v_lesson.title := p_draft ->> 'lessonTitle';
  end if;
  if (p_draft ->> 'markCompleted')::boolean and not v_lesson.absence_billable then
    v_lesson.status := 'COMPLETED';
  end if;
  update public.lessons l
     set notes = v_lesson.notes, title = v_lesson.title, status = v_lesson.status
   where l.id = p_lesson_id
     and (l.notes, l.title, l.status) is distinct from (v_lesson.notes, v_lesson.title, v_lesson.status);

  for v_item in select value from jsonb_array_elements(p_draft -> 'songs') loop
    v_song_id := (v_item ->> 'songId')::uuid;
    if v_song_id is null then
      insert into public.songs (title, author, is_draft, created_by)
      values (v_item #>> '{newSong,title}', v_item #>> '{newSong,author}', true, v_lesson.teacher_id)
      returning id into v_song_id;
      v_new_songs := v_new_songs + 1;
    end if;
    insert into public.lesson_songs as ls (lesson_id, song_id, status, notes)
    values (
      p_lesson_id,
      v_song_id,
      (v_item ->> 'status')::public.lesson_song_status,
      nullif(btrim(v_item ->> 'notes', c_blank), '')
    )
    on conflict (lesson_id, song_id) do update
      set status = excluded.status, notes = coalesce(excluded.notes, ls.notes);
  end loop;

  if v_homework is not null then
    insert into public.assignments (
      teacher_id, student_id, lesson_id, song_id, title, description, checklist,
      due_date, daily_target_minutes, submission_type, status
    )
    values (
      v_lesson.teacher_id,
      v_lesson.student_id,
      p_lesson_id,
      (v_homework ->> 'songId')::uuid,
      v_homework ->> 'title',
      nullif(v_homework ->> 'description', ''),
      v_homework -> 'checklist',
      -- No date chosen: due at the student's next lesson, if there is one.
      coalesce((v_homework ->> 'dueDate')::date, (
        select (n.scheduled_at at time zone 'UTC')::date
          from public.lessons n
         where n.student_id = v_lesson.student_id
           and n.deleted_at is null
           and n.status <> 'CANCELLED'
           and n.scheduled_at > v_lesson.scheduled_at
         order by n.scheduled_at
         limit 1
      )),
      (v_homework ->> 'dailyTargetMinutes')::integer,
      v_homework ->> 'submissionType',
      'not_started'
    )
    returning id into v_assignment_id;
  end if;

  for v_item in select value from jsonb_array_elements(p_draft -> 'skills') loop
    insert into public.student_skills as ss (student_id, skill_id, status, notes, last_assessed_at)
    values (
      v_lesson.student_id,
      (v_item ->> 'skillId')::uuid,
      v_item ->> 'status',
      nullif(btrim(v_item ->> 'note', c_blank), ''),
      now()
    )
    on conflict (student_id, skill_id) do update
      set status = excluded.status,
          notes = coalesce(excluded.notes, ss.notes),
          last_assessed_at = excluded.last_assessed_at;
  end loop;

  return jsonb_build_object(
    'outcome', 'applied',
    'new_songs', v_new_songs,
    'assignment_id', v_assignment_id,
    'student_id', v_lesson.student_id
  );
end;
$$;

comment on function public.apply_lesson_draft(uuid, jsonb) is
  'Writes an approved transcript draft (lesson, songs, homework, skills) in one transaction and marks it applied. Service role only; the app checks the caller first.';

revoke all on function public.apply_lesson_draft(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.apply_lesson_draft(uuid, jsonb) to service_role;
