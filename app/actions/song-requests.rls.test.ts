/**
 * Reviewing song requests through the real server actions, under real sessions
 * (`actAs`), on the dev stack: the action gate first, RLS behind it. Teacher A
 * teaches student A1, teacher B teaches B1; each student has one request.
 *
 * @see app/actions/song-requests.ts
 */
import {
  actAs,
  actAsAnonymous,
  createRlsUser,
  describeIfRls,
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
  undoSongRequestReview,
} from './song-requests';

describeIfRls('song request review on the real database', () => {
  let fx: TwoTeacherFixture;
  let demoTeacher: SeededUser;
  const token = `rls-song-request-${Date.now().toString(36)}`;
  const requests = { a: '', b: '' };

  const readRequest = async (id: string) => {
    const { data } = await fx.service
      .from('song_requests')
      .select('status, reviewed_by, review_notes')
      .eq('id', id)
      .single();
    return data;
  };
  const resetRequest = (id: string) =>
    updateRow(fx.service, 'song_requests', id, {
      status: 'pending',
      reviewed_by: null,
      review_notes: null,
    });

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    // Fixture users are demo accounts by default, which the gate blocks from writing.
    for (const user of [fx.teacherA, fx.teacherB, fx.studentA1, fx.studentB1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
    demoTeacher = await createRlsUser(fx.service, 'teacher', `request-demo-${token}`);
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
      request: { id: requests.a, status: 'approved' },
    });
    expect(await readRequest(requests.a)).toEqual({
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
    expect(await readRequest(requests.a)).toEqual({
      status: 'pending',
      reviewed_by: null,
      review_notes: null,
    });
    await expect(undoSongRequestReview(requests.a)).resolves.toEqual({
      ok: false,
      code: 'notReviewed',
    });
  });

  it("another teacher can neither decide nor undo a request of A's student", async () => {
    await actAs(fx.teacherB);
    await expect(reviewSongRequest(requests.a, { status: 'rejected' })).resolves.toEqual({
      ok: false,
      code: 'notFound',
    });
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

    await actAs(fx.teacherA);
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
