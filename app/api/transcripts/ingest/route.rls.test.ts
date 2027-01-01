/**
 * POST /api/transcripts/ingest on the real database: a recorder's transcript
 * lands only on the sender's own student.
 *
 * The route writes with the service role (it is called with API keys), so the
 * checks in `ingestTranscript` (#1261: `findNearbyLesson` scoped to the
 * sender, `lessonIsOwnedBy` on re-sends, `mayTeachStudentAs` before a new
 * lesson) are the whole boundary. Real route handler, real `api_keys` rows,
 * rows read back with the service role.
 *
 * @see app/api/transcripts/ingest/route.ts
 * @see lib/services/lesson-transcripts.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  actAsAnonymous,
  describeIfRls,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import {
  apiRequest,
  deleteApiKeys,
  readResponse,
  seedApiKey,
  type SeededApiKey,
} from '@/lib/testing/rls/api-request';
import { POST } from './route';

describeIfRls('/api/transcripts/ingest — own students only, on the real database', () => {
  let fx: TwoTeacherFixture;
  let keyA: SeededApiKey;
  let keyB: SeededApiKey;
  const token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const transcriptIds: string[] = [];

  const payload = (externalId: string, studentEmail: string, text: string) => ({
    source: 'paste',
    external_id: `rls-${token}-${externalId}`,
    started_at: new Date().toISOString(),
    student_email: studentEmail,
    transcript: text,
  });
  const ingest = async (bearer: string | undefined, body: Record<string, unknown>) =>
    readResponse(await POST(apiRequest('/api/transcripts/ingest', { bearer, body })));
  const lessonsOf = async (teacherId: string, studentId: string) => {
    const { data } = await fx.service
      .from('lessons')
      .select('id')
      .eq('teacher_id', teacherId)
      .eq('student_id', studentId);
    return (data ?? []).map((row) => row.id as string);
  };
  const transcriptsOn = async (lessonId: string) => {
    const { data } = await fx.service
      .from('lesson_transcripts')
      .select('id, body')
      .eq('lesson_id', lessonId);
    return data ?? [];
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    for (const user of [fx.teacherA, fx.teacherB, fx.studentA1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
    keyA = await seedApiKey(fx.service, fx.teacherA.userId, `ingest-a-${token}`);
    keyB = await seedApiKey(fx.service, fx.teacherB.userId, `ingest-b-${token}`);
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    if (transcriptIds.length > 0) {
      await fx.service.from('lesson_transcripts').delete().in('id', transcriptIds);
    }
    await deleteApiKeys(fx.service, [keyA?.id, keyB?.id].filter(Boolean) as string[]);
    // Lessons the route created belong to the fixture teachers and go with them.
    await fx.cleanup();
  });

  it('refuses an anonymous caller (401)', async () => {
    actAsAnonymous();
    const { status } = await ingest(undefined, payload('anon', fx.studentA1.email, 'x'.repeat(40)));
    expect(status).toBe(401);
  });

  it('refuses a student session (403)', async () => {
    await actAs(fx.studentA1);
    const { status } = await ingest(
      undefined,
      payload('student', fx.studentA1.email, 'Uczeń wysyła własny zapis lekcji.')
    );
    expect(status).toBe(403);
    expect(await transcriptsOn(fx.lessonA.id)).toEqual([]);
  });

  it("teacher B's key cannot attach to, or create a lesson for, teacher A's student", async () => {
    actAsAnonymous();
    const { status, json } = await ingest(
      keyB.key,
      payload('cross', fx.studentA1.email, 'Nauczyciel B próbuje dopisać zapis do ucznia A.')
    );
    expect(status).toBe(403);
    expect(json.code).toBe('not_your_student');
    // Neither A's lesson in the window nor a new lesson of B's with A1.
    expect(await transcriptsOn(fx.lessonA.id)).toEqual([]);
    expect(await lessonsOf(fx.teacherB.id, fx.studentA1.id)).toEqual([]);
  });

  it("teacher A's key attaches to their own lesson in the window (200, no new lesson)", async () => {
    actAsAnonymous();
    const text = 'Nauczyciel A: zapis lekcji z uczniem A1, akordy otwarte.';
    const { status, json } = await ingest(keyA.key, payload('own', fx.studentA1.email, text));
    expect(status).toBe(200);
    expect(json).toMatchObject({ lessonId: fx.lessonA.id, lessonCreated: false });
    transcriptIds.push(json.transcriptId as string);
    expect(await transcriptsOn(fx.lessonA.id)).toEqual([{ id: json.transcriptId, body: text }]);
  });

  it("teacher B cannot overwrite teacher A's transcript by re-sending its external_id", async () => {
    actAsAnonymous();
    const { status, json } = await ingest(
      keyB.key,
      payload('own', fx.studentB1.email, 'Nadpisane przez nauczyciela B — nie powinno się udać.')
    );
    expect(status).toBe(403);
    expect(json.code).toBe('not_your_student');
    const [stored] = await transcriptsOn(fx.lessonA.id);
    expect(stored.body).toBe('Nauczyciel A: zapis lekcji z uczniem A1, akordy otwarte.');
  });

  // Last: it cancels teacher B's fixture lesson.
  it('a cancelled lesson in the window is not used: a new one is made, once', async () => {
    await updateRow(fx.service, 'lessons', fx.lessonB.id, { status: 'CANCELLED' });
    actAsAnonymous();
    const body = payload('new', fx.studentB1.email.toUpperCase(), 'Pierwsza wersja zapisu lekcji.');
    const first = await ingest(keyB.key, body);
    expect(first.status).toBe(201);
    expect(first.json.lessonCreated).toBe(true);
    const lessonId = first.json.lessonId as string;
    expect(lessonId).not.toBe(fx.lessonB.id);
    const { data: lesson } = await fx.service
      .from('lessons')
      .select('teacher_id, student_id, status')
      .eq('id', lessonId)
      .single();
    expect(lesson).toEqual({
      teacher_id: fx.teacherB.id,
      student_id: fx.studentB1.id,
      status: 'SCHEDULED',
    });

    const again = await ingest(keyB.key, { ...body, transcript: 'Druga wersja zapisu lekcji.' });
    expect(again.status).toBe(200);
    expect(again.json).toMatchObject({ lessonId, transcriptId: first.json.transcriptId });
    expect(await lessonsOf(fx.teacherB.id, fx.studentB1.id)).toHaveLength(2);
    expect(await transcriptsOn(lessonId)).toEqual([
      { id: first.json.transcriptId, body: 'Druga wersja zapisu lekcji.' },
    ]);
    expect(await transcriptsOn(fx.lessonB.id)).toEqual([]);
  });
});
