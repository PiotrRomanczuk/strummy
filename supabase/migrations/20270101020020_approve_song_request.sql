-- approve_song_request: approving a student's request puts the song in their
-- repertoire (OpenProject #2722).
--
-- In one transaction: the decision, the song, the student's repertoire entry and
-- the link request -> song. When any step fails the request stays pending.
--
-- Which song: the one this request was linked to before (approved, taken back,
-- approved again), else a song with the same title and artist that is published
-- or the caller's own; else, for a request without an artist, the published song
-- with that title when there is exactly one; else a new draft owned by the caller
-- (several artists share the title: the teacher picks). The row lock lets one
-- of two approvals of a request through; the advisory lock makes two requests for
-- the same song, approved at once, share it.
--
-- Runs with the caller's rights: the policies on song_requests, songs and
-- student_repertoire decide. A request the caller may not change is 'not_found'.
--
-- Additive: code that does not call it works as before. Safe to re-run.

create or replace function public.approve_song_request(
  p_request_id uuid,
  p_review_notes text default null
)
returns jsonb
language plpgsql
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_reviewer uuid := public.current_profile_id();
  v_request public.song_requests%rowtype;
  v_title text;
  v_artist text;
  v_song_id uuid;
begin
  select * into v_request
    from public.song_requests
   where id = p_request_id
     for update;
  if not found or v_reviewer is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if v_request.status <> 'pending' then
    return jsonb_build_object('outcome', 'already_reviewed');
  end if;

  v_title := btrim(v_request.title);
  v_artist := nullif(btrim(v_request.artist), '');
  perform pg_advisory_xact_lock(
    hashtextextended('song_request:' || lower(v_title) || '|' || lower(coalesce(v_artist, '')), 0)
  );

  select s.id into v_song_id
    from public.songs s
   where s.id = v_request.song_id and s.deleted_at is null;

  if v_song_id is null then
    select s.id into v_song_id
      from public.songs s
     where s.deleted_at is null
       and lower(btrim(s.title)) = lower(v_title)
       and lower(coalesce(btrim(s.author), '')) = lower(coalesce(v_artist, ''))
       and (not s.is_draft or public.owns_content(s.created_by))
     order by s.is_draft, s.created_at, s.id
     limit 1;
  end if;

  if v_song_id is null and v_artist is null then
    select (array_agg(s.id))[1] into v_song_id
      from public.songs s
     where s.deleted_at is null
       and not s.is_draft
       and lower(btrim(s.title)) = lower(v_title)
    having count(*) = 1;
  end if;

  if v_song_id is null then
    insert into public.songs (title, author, is_draft, created_by, youtube_url, spotify_link_url, ultimate_guitar_link)
    values (
      v_title,
      v_artist,
      true,
      v_reviewer,
      case when v_request.url ~* '^https?://((www|m|music)\.)?(youtube\.com|youtu\.be)/' then v_request.url end,
      case when v_request.url ~* '^https?://open\.spotify\.com/' then v_request.url end,
      case when v_request.url ~* '^https?://((www|tabs)\.)?ultimate-guitar\.com/' then v_request.url end
    )
    returning id into v_song_id;
  end if;

  -- An entry the student already has keeps its progress; a hidden one is shown again.
  insert into public.student_repertoire as sr (student_id, song_id, assigned_by)
  values (v_request.student_id, v_song_id, v_reviewer)
  on conflict (student_id, song_id) do update
    set is_active = true
    where sr.is_active is not true;

  update public.song_requests
     set status = 'approved',
         review_notes = p_review_notes,
         reviewed_by = v_reviewer,
         song_id = v_song_id
   where id = p_request_id;

  return jsonb_build_object('outcome', 'approved', 'song_id', v_song_id);
end;
$$;

revoke all on function public.approve_song_request(uuid, text) from public, anon;
grant execute on function public.approve_song_request(uuid, text) to authenticated;
