/**
 * Who may write a lesson's summary and its transcript draft, through every
 * route and action that does (managedLessonClient): an admin, or the lesson's
 * teacher while they teach the student, as for any other edit of a lesson.
 * Reading stays open to the lesson's teacher. These writes run on the service
 * role, so the app's own check is what is tested.
 *
 * Fixture: teacher A teaches A1, and gave a lesson to `former`, whose
 * collaboration has ended; teacher B is another teacher. Only the AI is faked.
 */
import '@/tests/helpers/no-log-persist';
import { GET as readSummary, POST as writeSummary } from '@/app/api/lessons/[id]/summary/route';
import { POST as applyDraft } from '@/app/api/lessons/[id]/transcript-draft/apply/route';
import {
  GET as readDraft,
  POST as generateDraft,
} from '@/app/api/lessons/[id]/transcript-draft/route';
import * as summary from '@/app/dashboard/lessons/lesson-summary-actions';
import * as draft from '@/app/dashboard/lessons/transcript-draft-actions';
import { apiRequest, readResponse } from './api-request';
import {
  actAs,
  createRlsUser,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from './index';

jest.mock('@/lib/ai/providers/text-output', () => ({
  generateTextOutput: async () => ({ text: 'Dobra robota.' }),
}));
jest.mock('@/lib/services/lesson-transcript-draft', () => ({
  generateLessonDraft: async () => ({ ok: true, draft: {}, model: 'fake' }),
}));

type Route = (request: Request, context: { params: Promise<{ id: string }> }) => Promise<Response>;
type Login = Awaited<ReturnType<typeof createRlsUser>>;
type Answer = { success?: boolean; error?: string };

const APPROVED = {
  lessonTitle: null,
  notes: 'Notatka ze szkicu',
  markCompleted: false,
  songs: [],
  assignment: {
    title: 'Zadanie ze szkicu',
    description: '',
    checklist: [],
    songId: null,
    dueDate: null,
    dailyTargetMinutes: null,
    submissionType: 'self_report' as const,
  },
  skills: [],
};

/** Calls a route; answers `{ error }` or `{}`, as the actions do. */
const call = async (route: Route, id: string, body?: unknown): Promise<Answer> => {
  const request = apiRequest(`/api/lessons/${id}`, { body });
  const { json } = await readResponse(await route(request, { params: Promise.resolve({ id }) }));
  return json.error ? { error: json.error as string } : {};
};

const WRITES: Array<[string, (id: string) => Promise<Answer>]> = [
  ['POST summary: save', (id) => call(writeSummary, id, { text: 'Nowe podsumowanie' })],
  ['POST summary: generate', (id) => call(writeSummary, id, { regenerate: true })],
  ['POST transcript-draft', (id) => call(generateDraft, id, {})],
  ['POST transcript-draft/apply', (id) => call(applyDraft, id, APPROVED)],
  ['saveLessonSummaryAction', (id) => summary.saveLessonSummaryAction(id, 'Nowe')],
  ['sendLessonSummaryAction', (id) => summary.sendLessonSummaryAction(id, 'Nowe')],
  ['generateLessonSummaryAction', (id) => summary.generateLessonSummaryAction(id)],
  ['generateLessonDraftAction', (id) => draft.generateLessonDraftAction(id)],
  ['applyLessonDraftAction', (id) => draft.applyLessonDraftAction(id, APPROVED)],
  ['dismissLessonDraftAction', (id) => draft.dismissLessonDraftAction(id)],
];

describeIfRls('writes of a lesson summary and a transcript draft', () => {
  let fx: TwoTeacherFixture;
  let former: Login;
  let admin: Login;

  /** A lesson of teacher A with a ready draft. */
  const seedLesson = async (studentId: string) => {
    const lesson = { teacher_id: fx.teacherA.id, student_id: studentId, notes: 'Notatka' };
    const id = await seedRow(fx.service, 'lessons', {
      ...lesson,
      title: 'RLS szkic',
      scheduled_at: '2026-12-01T10:00:00Z',
    });
    const transcript = { lesson_id: id, source: 'paste', body: 'Zapis', draft_status: 'ready' };
    await seedRow(fx.service, 'lesson_transcripts', transcript);
    if (studentId !== former.id) return id;
    // A lesson written by the server starts the collaboration again: end it.
    const { error } = await fx.service
      .from('teacher_student_links')
      .update({ ended_at: new Date(Date.now() + 60_000).toISOString() })
      .match({ teacher_id: fx.teacherA.id, student_id: former.id })
      .is('ended_at', null);
    expect(error).toBeNull();
    return id;
  };
  /** Everything these writes could change. */
  const stateOf = async (lessonId: string) => {
    const read = async (table: string, column: string) => {
      const { data, error } = await fx.service.from(table).select('*').eq(column, lessonId);
      expect(error).toBeNull();
      return data;
    };
    return Promise.all([
      read('lessons', 'id'),
      read('lesson_transcripts', 'lesson_id'),
      read('assignments', 'lesson_id'),
      read('in_app_notifications', 'entity_id'),
      read('notification_queue', 'entity_id'),
    ]);
  };
  let formerLesson = '';

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    const tag = `draft-${Date.now().toString(36)}`;
    const real = { is_development: false }; // demo accounts are refused before any of this
    former = await createRlsUser(fx.service, 'student', `former-${tag}`, real);
    admin = await createRlsUser(fx.service, 'admin', tag, real);
    for (const { id } of [fx.teacherA, fx.teacherB]) {
      await updateRow(fx.service, 'profiles', id, real);
    }
    formerLesson = await seedLesson(former.id);
  }, 60_000);

  afterAll(async () => {
    for (const user of [former, admin]) {
      if (user) await fx.service.auth.admin.deleteUser(user.userId);
    }
    await fx?.cleanup();
  });

  it('an applied draft completes a lesson, but not a missed one the admin counted', async () => {
    await actAs(fx.teacherA);
    const approved = { ...APPROVED, markCompleted: true };
    const stored = async (id: string) => {
      const columns = 'status, absence_billable, notes';
      const { data, error } = await fx.service.from('lessons').select(columns).eq('id', id);
      expect(error).toBeNull();
      return data;
    };
    const notes = 'Notatka\n\nNotatka ze szkicu';

    const held = await seedLesson(fx.studentA1.id);
    expect(await call(applyDraft, held, approved)).toEqual({});
    expect(await stored(held)).toEqual([{ status: 'COMPLETED', absence_billable: false, notes }]);

    const counted = await seedLesson(fx.studentA1.id);
    const mark = { status: 'CANCELLED', absence_billable: true };
    await updateRow(fx.service, 'lessons', counted, mark);
    expect(await call(applyDraft, counted, approved)).toEqual({});
    expect(await stored(counted)).toEqual([{ ...mark, notes }]);
  });

  describe.each<[string, () => Login, string]>([
    ['the former teacher', () => fx.teacherA, 'This collaboration has ended'],
    ['another teacher', () => fx.teacherB, 'Lesson not found'],
    ['the student', () => former, 'Forbidden'],
  ])('%s is refused and nothing changes', (_who, user, refusal) => {
    beforeAll(async () => actAs(user()));

    it.each(WRITES)('%s', async (_name, write) => {
      const before = await stateOf(formerLesson);
      expect(await write(formerLesson)).toMatchObject({ error: refusal });
      expect(await stateOf(formerLesson)).toEqual(before);
    });
  });

  describe.each<[string, () => Login, () => string]>([
    ['the teacher of the student', () => fx.teacherA, () => fx.studentA1.id],
    ['an admin, after the end too', () => admin, () => former.id],
  ])('%s is served', (_who, user, student) => {
    beforeAll(async () => actAs(user()));

    it.each(WRITES)('%s', async (_name, write) => {
      const id = await seedLesson(student());
      expect((await write(id)).error).toBeUndefined();
    });
  });

  it('the former teacher still reads both', async () => {
    await actAs(fx.teacherA);
    expect(await call(readSummary, formerLesson)).toEqual({});
    expect(await call(readDraft, formerLesson)).toEqual({});
  });

  it("a new song of an approved draft belongs to the lesson's teacher", async () => {
    await actAs(fx.teacherA);
    const title = `RLS draft song ${Date.now().toString(36)}`;
    const songs = [
      { songId: null, newSong: { title, author: null }, status: 'to_learn' as const, notes: '' },
    ];
    const id = await seedLesson(fx.studentA1.id);
    expect(await call(applyDraft, id, { ...APPROVED, songs })).toEqual({});

    const { data } = await fx.service.from('songs').select('id, created_by').eq('title', title);
    await fx.service.from('songs').delete().eq('title', title);
    expect(data).toEqual([{ id: expect.any(String), created_by: fx.teacherA.id }]);
  });
});
