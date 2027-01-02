/**
 * Reviewing song requests through the real server actions, under real sessions
 * (`actAs`), on the dev stack: the action gate first, RLS behind it. Teacher A
 * teaches student A1, teacher B teaches B1; each student has one request.
 * An approval puts the song in the student's repertoire, in one transaction
 * (migration 20270101020020_approve_song_request.sql).
 *
 * Sending a request and listing them: song-requests.list.rls.test.ts.
 *
 * @see app/actions/song-requests.ts
 */
import { createClient } from '@supabase/supabase-js';

import {
  actAs,
  actAsAnonymous,
  createRlsUser,
  describeIfRls,
  readRlsEnv,
  revalidatedPaths,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type SeededUser,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import {
  getPendingSongRequestCount,
  reviewSongRequest,
  submitSongRequest,
  undoSongRequestReview,
} from './song-requests';

describeIfRls('song request review on the real database', () => {
  let fx: TwoTeacherFixture;
  let demoTeacher: SeededUser;
  const token = `RLS song-request-${Date.now().toString(36)}`;
  const requests = { a: '', b: '' };
  const extraRequests: string[] = [];

  const readRequest = async (id: string) => {
    const { data } = await fx.service
      .from('song_requests')
      .select('status, reviewed_by, review_notes, song_id')
      .eq('id', id)
      .single();
    return data;
  };
  const resetRequest = (id: string) =>
    updateRow(fx.service, 'song_requests', id, {
      status: 'pending',
      reviewed_by: null,
      review_notes: null,
      song_id: null,
    });
  /** Songs of this run, by exact title. */
  const songsTitled = async (title: string) => {
    const { data, error } = await fx.service
      .from('songs')
      .select('id, author, is_draft, created_by, youtube_url')
      .eq('title', title);
    if (error) throw new Error(error.message);
    return data;
  };
  /** The student's own view of their repertoire, songs included. */
  const repertoireOf = async (student: SeededUser, songId: string) => {
    const { data, error } = await student.client
      .from('student_repertoire')
      .select('is_active, current_status, assigned_by, song:songs(title)')
      .match({ student_id: student.id, song_id: songId });
    if (error) throw new Error(error.message);
    return data;
  };
  const approve = async (id: string) => {
    const result = await reviewSongRequest(id, { status: 'approved' });
    if (!result.ok || !result.request.songId) throw new Error(JSON.stringify(result));
    return result.request.songId;
  };
  const newRequest = async (student: SeededUser, values: Record<string, unknown>) => {
    const id = await seedRow(fx.service, 'song_requests', { student_id: student.id, ...values });
    extraRequests.push(id);
    return id;
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    // Fixture users are demo accounts by default, which the gate blocks from writing.
    for (const user of [fx.teacherA, fx.teacherB, fx.studentA1, fx.studentB1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
    demoTeacher = await createRlsUser(fx.service, 'teacher', 'request-demo');
    requests.a = await seedRow(fx.service, 'song_requests', {
      student_id: fx.studentA1.id,
      title: `${token}-a`,
    });
    requests.b = await seedRow(fx.service, 'song_requests', {
      student_id: fx.studentB1.id,
      title: `${token}-b`,
    });
  }, 60_000);

  afterEach(async () => {
    for (const id of Object.values(requests)) if (id) await resetRequest(id);
    if (extraRequests.length > 0) {
      await fx.service.from('song_requests').delete().in('id', extraRequests.splice(0));
    }
    // The repertoire entries go with the songs. Some titles here are upper case.
    await fx.service.from('songs').delete().ilike('title', `${token}%`);
  });

  afterAll(async () => {
    const ids = Object.values(requests).filter(Boolean);
    if (ids.length > 0) await fx.service.from('song_requests').delete().in('id', ids);
    if (demoTeacher) await fx.service.auth.admin.deleteUser(demoTeacher.userId);
    await fx?.cleanup();
  });

  it('a teacher approves a request of their own student, and can take it back', async () => {
    await actAs(fx.teacherA);
    await expect(
      reviewSongRequest(requests.a, { status: 'approved', reviewNotes: 'ok' })
    ).resolves.toEqual({
      ok: true,
      code: 'approved',
      request: { id: requests.a, status: 'approved', songId: expect.any(String) },
    });
    expect(await readRequest(requests.a)).toMatchObject({
      status: 'approved',
      reviewed_by: fx.teacherA.id,
      review_notes: 'ok',
    });
    expect(revalidatedPaths).toContain('/dashboard/songs/requests');

    await expect(reviewSongRequest(requests.a, { status: 'rejected' })).resolves.toEqual({
      ok: false,
      code: 'alreadyReviewed',
    });
    await expect(undoSongRequestReview(requests.a)).resolves.toEqual({
      ok: true,
      code: 'undone',
      request: { id: requests.a, status: 'pending' },
    });
    expect(await readRequest(requests.a)).toMatchObject({
      status: 'pending',
      reviewed_by: null,
      review_notes: null,
    });
    await expect(undoSongRequestReview(requests.a)).resolves.toEqual({
      ok: false,
      code: 'notReviewed',
    });
  });

  it('an approved request is in the repertoire of the student, as a draft of the teacher', async () => {
    const title = `${token}-new`;
    const url = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
    const id = await newRequest(fx.studentA1, { title, artist: 'Artist', url });
    await actAs(fx.teacherA);
    const songId = await approve(id);

    expect(await songsTitled(title)).toEqual([
      {
        id: songId,
        author: 'Artist',
        is_draft: true,
        created_by: fx.teacherA.id,
        youtube_url: url,
      },
    ]);
    expect(await readRequest(id)).toMatchObject({ status: 'approved', song_id: songId });
    expect(await repertoireOf(fx.studentA1, songId)).toEqual([
      {
        is_active: true,
        current_status: 'to_learn',
        assigned_by: fx.teacherA.id,
        song: { title },
      },
    ]);
    expect(await repertoireOf(fx.studentB1, songId)).toEqual([]);
  });

  it('approving twice, at once or after an undo, leaves one song and one entry', async () => {
    const title = `${token}-twice`;
    const id = await newRequest(fx.studentA1, { title });
    await actAs(fx.teacherA);
    const both = await Promise.all([
      reviewSongRequest(id, { status: 'approved' }),
      reviewSongRequest(id, { status: 'approved' }),
    ]);
    expect(both.map((result) => result.code).sort()).toEqual(['alreadyReviewed', 'approved']);
    const [song] = await songsTitled(title);

    await undoSongRequestReview(id);
    // The teacher may have corrected the title in between: the request still knows its song.
    await updateRow(fx.service, 'songs', song.id, { title: `${title}-corrected` });
    expect(await approve(id)).toBe(song.id);
    expect(await songsTitled(title)).toHaveLength(0);
    expect(await repertoireOf(fx.studentA1, song.id)).toHaveLength(1);
  });

  it('two requests for one song approved at once share it', async () => {
    const title = `${token}-shared`;
    const ids = [
      await newRequest(fx.studentA1, { title, artist: 'Artist' }),
      await newRequest(fx.studentA1, { title: ` ${title.toUpperCase()} `, artist: 'artist' }),
    ];
    await actAs(fx.teacherA);
    const [first, second] = await Promise.all(ids.map(approve));
    expect(second).toBe(first);
  });

  it('uses a published song of the library and shows a hidden entry again', async () => {
    const title = `${token}-library`;
    const published = await seedRow(fx.service, 'songs', { title, author: 'Artist' });
    await seedRow(fx.service, 'student_repertoire', {
      student_id: fx.studentA1.id,
      song_id: published,
      current_status: 'started',
      is_active: false,
    });
    const id = await newRequest(fx.studentA1, { title, artist: 'Artist' });
    await actAs(fx.teacherA);
    expect(await approve(id)).toBe(published);
    expect(await repertoireOf(fx.studentA1, published)).toMatchObject([
      { is_active: true, current_status: 'started' },
    ]);
  });

  it('a request without an artist uses the one published song with that title', async () => {
    const title = `${token}-no-artist`;
    const published = await seedRow(fx.service, 'songs', { title, author: 'Artist' });
    const id = await newRequest(fx.studentA1, { title: ` ${title.toUpperCase()} `, artist: '  ' });
    await actAs(fx.teacherA);
    expect(await approve(id)).toBe(published);
    expect(await songsTitled(title)).toHaveLength(1);
    expect(await repertoireOf(fx.studentA1, published)).toHaveLength(1);
  });

  it('a request without an artist gets a draft when two artists share the title', async () => {
    const title = `${token}-two-artists`;
    const library = [
      await seedRow(fx.service, 'songs', { title, author: 'Artist' }),
      await seedRow(fx.service, 'songs', { title, author: 'Other artist' }),
    ];
    const id = await newRequest(fx.studentA1, { title });
    await actAs(fx.teacherA);
    const songId = await approve(id);
    expect(library).not.toContain(songId);
    expect((await songsTitled(title)).find((song) => song.id === songId)).toMatchObject({
      author: null,
      is_draft: true,
      created_by: fx.teacherA.id,
    });
  });

  it('a request that names another artist does not get the published song', async () => {
    const title = `${token}-other-artist`;
    const published = await seedRow(fx.service, 'songs', { title, author: 'Artist' });
    const id = await newRequest(fx.studentA1, { title, artist: 'Somebody else' });
    await actAs(fx.teacherA);
    expect(await approve(id)).not.toBe(published);
  });

  it("does not hand out another teacher's draft", async () => {
    const title = `${token}-draft`;
    const draft = await seedRow(fx.service, 'songs', {
      title,
      is_draft: true,
      created_by: fx.teacherB.id,
    });
    const id = await newRequest(fx.studentA1, { title });
    await actAs(fx.teacherA);
    expect(await approve(id)).not.toBe(draft);
  });

  it('a rejected request adds nothing', async () => {
    await actAs(fx.teacherA);
    await expect(reviewSongRequest(requests.a, { status: 'rejected' })).resolves.toEqual({
      ok: true,
      code: 'rejected',
      request: { id: requests.a, status: 'rejected' },
    });
    expect(await readRequest(requests.a)).toEqual({
      status: 'rejected',
      reviewed_by: fx.teacherA.id,
      review_notes: null,
      song_id: null,
    });
    expect(await songsTitled(`${token}-a`)).toEqual([]);
  });

  it('the database function itself refuses whoever does not teach the student', async () => {
    for (const caller of [fx.teacherB, fx.studentA1]) {
      const { data, error } = await caller.client.rpc('approve_song_request', {
        p_request_id: requests.a,
      });
      expect(error).toBeNull();
      expect(data).toEqual({ outcome: 'not_found' });
    }
    const env = readRlsEnv()!;
    const anon = createClient(env.supabaseUrl, env.anonKey, { auth: { persistSession: false } });
    const { error } = await anon.rpc('approve_song_request', {
      p_request_id: requests.a,
    });
    expect(error?.code).toBe('42501');
    expect((await readRequest(requests.a))?.status).toBe('pending');
    expect(await songsTitled(`${token}-a`)).toEqual([]);
  });

  it('a new request tells the teacher of the student, and nobody else', async () => {
    await actAs(fx.studentA1);
    const title = `${token}-asked`;
    const sent = await submitSongRequest({ title });
    if (!sent.request) throw new Error(sent.error);
    extraRequests.push(sent.request.id);

    const { data } = await fx.service
      .from('in_app_notifications')
      .select('profile_id, notification_type, body, action_url')
      .eq('entity_id', sent.request.id);
    expect(data).toEqual([
      {
        profile_id: fx.teacherA.id,
        notification_type: 'song_request_submitted',
        body: expect.stringContaining(`asked for "${title}"`),
        action_url: '/dashboard/songs/requests',
      },
    ]);
  });

  it("another teacher can neither decide nor undo a request of A's student", async () => {
    await actAs(fx.teacherB);
    for (const status of ['rejected', 'approved'] as const) {
      await expect(reviewSongRequest(requests.a, { status })).resolves.toEqual({
        ok: false,
        code: 'notFound',
      });
    }
    expect((await readRequest(requests.a))?.status).toBe('pending');

    await updateRow(fx.service, 'song_requests', requests.a, { status: 'approved' });
    await expect(undoSongRequestReview(requests.a)).resolves.toEqual({
      ok: false,
      code: 'notFound',
    });
    expect((await readRequest(requests.a))?.status).toBe('approved');
  });

  it('counts only the pending requests of the caller’s own students', async () => {
    await actAs(fx.teacherA);
    await expect(getPendingSongRequestCount()).resolves.toEqual({ ok: true, count: 1 });
    await reviewSongRequest(requests.a, { status: 'rejected' });
    await expect(getPendingSongRequestCount()).resolves.toEqual({ ok: true, count: 0 });

    await actAs(fx.teacherB);
    await expect(getPendingSongRequestCount()).resolves.toEqual({ ok: true, count: 1 });
  });

  it('refuses students, visitors, demo accounts and malformed input with a code', async () => {
    await actAs(fx.studentA1);
    await expect(reviewSongRequest(requests.a, { status: 'approved' })).resolves.toEqual({
      ok: false,
      code: 'notAllowed',
    });
    await expect(getPendingSongRequestCount()).resolves.toEqual({ ok: false, code: 'notAllowed' });

    actAsAnonymous();
    await expect(undoSongRequestReview(requests.a)).resolves.toEqual({
      ok: false,
      code: 'notAuthenticated',
    });

    await actAs(demoTeacher);
    await expect(reviewSongRequest(requests.a, { status: 'approved' })).resolves.toEqual({
      ok: false,
      code: 'demoAccount',
    });
    await expect(undoSongRequestReview(requests.a)).resolves.toEqual({
      ok: false,
      code: 'demoAccount',
    });

    await actAs(fx.teacherA);
    // @ts-expect-error - a request is put back to pending with the undo, not with a review
    await expect(reviewSongRequest(requests.a, { status: 'pending' })).resolves.toEqual({
      ok: false,
      code: 'invalidInput',
    });
    await expect(reviewSongRequest('not-a-uuid', { status: 'approved' })).resolves.toEqual({
      ok: false,
      code: 'invalidInput',
    });
    await expect(undoSongRequestReview('not-a-uuid')).resolves.toEqual({
      ok: false,
      code: 'invalidInput',
    });
    expect((await readRequest(requests.a))?.status).toBe('pending');
  });
});
