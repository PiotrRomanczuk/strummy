/**
 * What an AI prompt is told about one student, read from the real database:
 * their teacher gets the lessons, homework, songs and skills, another teacher
 * nothing, and nobody anything when no student was chosen. What is scoped to
 * the caller instead: context-fetcher.rls.test.ts.
 *
 * @see lib/ai/registry/context-fetcher.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type SeededUser,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { fetchContextData } from './context-fetcher';

/** What each context answers when there is nothing to tell. */
const NOTHING: Record<string, unknown> = {
  currentStudent: null,
  studentData: [],
  studentLessons: [],
  studentAssignments: [],
  studentRepertoire: [],
  studentSkillProfile: '',
};

describeIfRls('fetchContextData — one student in a prompt', () => {
  let fx: TwoTeacherFixture;
  /** What the prompt of teacher A holds about student A1. */
  const known: Record<string, unknown> = {};

  /** Asked by whoever is signed in; `caller` is who the prompt is for. */
  const fetchFor = (caller: SeededUser, key: string, studentId?: string) =>
    fetchContextData(key, {
      userId: caller.userId,
      profileId: caller.id,
      userRole: 'teacher',
      sessionId: 'session_1',
      requestId: 'req_1',
      timestamp: new Date(),
      entityType: studentId && 'student',
      entityId: studentId,
      contextData: studentId ? { studentIds: [studentId] } : {},
    });

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    const own = { teacher_id: fx.teacherA.id, student_id: fx.studentA1.id };
    await updateRow(fx.service, 'profiles', fx.studentA1.id, { student_status: 'active' });
    known.currentStudent = {
      full_name: expect.stringContaining('RLS student a1-'),
      is_active: true,
      student_status: 'active',
      created_at: expect.any(String),
    };
    known.studentData = [known.currentStudent];

    // The last five of seven; the seventh is the fixture's own.
    const lessons: Record<string, string>[] = [];
    for (const day of [1, 2, 3, 4, 5, 6]) {
      const scheduled_at = `2035-01-0${day}T10:00:00+00:00`;
      const row = { title: `RLS lesson ${day}`, notes: `RLS note ${day}`, scheduled_at };
      const id = await seedRow(fx.service, 'lessons', { ...own, ...row });
      lessons.unshift({ ...row, id, status: 'SCHEDULED' });
    }
    known.studentLessons = lessons.slice(0, 5);

    const homework = async (title: string, due_date: string) => {
      const row = { title, due_date, description: 'RLS homework' };
      const id = await seedRow(fx.service, 'assignments', { ...own, ...row });
      return { ...row, id, status: 'not_started' };
    };
    const later = await homework('RLS later', '2035-02-01');
    known.studentAssignments = [await homework('RLS sooner', '2035-01-01'), later];

    // One song in two lessons: the status of the later entry counts.
    const song_id = await fx.seedSong('context');
    await updateRow(fx.service, 'songs', song_id, { author: 'RLS author' });
    const inLesson = (lesson_id: string, status: string, created_at: string) =>
      seedRow(fx.service, 'lesson_songs', { lesson_id, song_id, status, created_at });
    await inLesson(lessons[1].id, 'started', '2026-01-01T10:00:00Z');
    await inLesson(lessons[0].id, 'mastered', '2026-02-01T10:00:00Z');
    const title = expect.stringContaining('context');
    known.studentRepertoire = [{ title, author: 'RLS author', status: 'mastered' }];

    // By name, a skill that another test run adds never comes first.
    const catalogue = fx.service.from('skills').select('id, name, category');
    const { data, error } = await catalogue.order('name').limit(1);
    if (error || !data[0]) throw new Error(`no skill to assess: ${error?.message}`);
    const [skill] = data;
    const assessment = { student_id: fx.studentA1.id, skill_id: skill.id, status: 'developing' };
    await seedRow(fx.service, 'student_skills', assessment);
    known.studentSkillProfile = `${skill.category}: ${skill.name} (developing)`;

    // Teacher B has the same kinds of rows to read, so only the chosen student keeps them out.
    const ofB = { teacher_id: fx.teacherB.id, student_id: fx.studentB1.id };
    await seedRow(fx.service, 'assignments', { ...ofB, title: 'RLS of B1' });
    await seedRow(fx.service, 'lesson_songs', { lesson_id: fx.lessonB.id, song_id });
    await seedRow(fx.service, 'student_skills', { ...assessment, student_id: fx.studentB1.id });
  }, 60_000);

  afterAll(async () => {
    await fx?.cleanup();
  });

  it.each(Object.keys(NOTHING))('%s: told to the own teacher, not to another', async (key) => {
    await actAs(fx.teacherA);
    expect(await fetchFor(fx.teacherA, key, fx.studentA1.id)).toEqual(known[key]);
    expect(await fetchFor(fx.teacherA, key)).toEqual(NOTHING[key]);
    await actAs(fx.teacherB);
    expect(await fetchFor(fx.teacherB, key, fx.studentA1.id)).toEqual(NOTHING[key]);
  });

  describe('a read that fails', () => {
    const read = (key: string) => fetchFor(fx.teacherA, key, fx.studentA1.id);
    const timedOut = { code: '57014', message: 'canceling statement' };
    let database: jest.SpyInstance;

    beforeAll(async () => {
      await actAs(fx.teacherA);
    });

    beforeEach(() => {
      database = jest.spyOn(globalThis, 'fetch');
      database.mockImplementation(async () => Response.json(timedOut, { status: 500 }));
    });

    afterEach(() => database.mockRestore());

    it.each(['currentUser', 'currentStudent', 'studentData'])('%s: is an error', async (key) => {
      await expect(read(key)).rejects.toThrow('Failed to fetch');
    });

    // Known fault: the answer is empty, and the prompt says "No songs in repertoire." or the like.
    it.failing.each([
      'recentLessons',
      'lessonHistory',
      'assignmentHistory',
      'studentLessons',
      'studentAssignments',
      'studentRepertoire',
      'studentSkillProfile',
      'schoolStats',
      'enrollmentData',
    ])('%s: is an error, not an empty answer', async (key) => {
      await expect(read(key)).rejects.toThrow();
    });
  });
});
