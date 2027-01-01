/**
 * The rule itself (who may read or change a lesson) and the lookup's failure
 * paths. The same rule against the real database: `lesson-access.rls.test.ts`.
 */
import {
  canEditLesson,
  canViewLesson,
  lessonEditableBy,
  loadLessonParties,
  type LessonViewer,
} from './lesson-access';

jest.mock('server-only', () => ({}));
const mockLogError = jest.fn();
jest.mock('@/lib/logger', () => ({
  createLogger: () => ({ error: (...args: unknown[]) => mockLogError(...args) }),
}));

const LESSON = { teacherId: 'teacher-a', studentId: 'student-a' };
const admin: LessonViewer = { profileId: 'admin-1', isAdmin: true, isTeacher: false };
const owner: LessonViewer = { profileId: 'teacher-a', isAdmin: false, isTeacher: true };
const otherTeacher: LessonViewer = { profileId: 'teacher-b', isAdmin: false, isTeacher: true };
const ownStudent: LessonViewer = { profileId: 'student-a', isAdmin: false, isTeacher: false };
const otherStudent: LessonViewer = { profileId: 'student-b', isAdmin: false, isTeacher: false };
const noProfile: LessonViewer = { isAdmin: false, isTeacher: true };

describe('canViewLesson / canEditLesson', () => {
  it.each([
    ['admin', admin, true, true],
    ['the lesson teacher', owner, true, true],
    ['another teacher', otherTeacher, false, false],
    ['the lesson student', ownStudent, true, false],
    ['another student', otherStudent, false, false],
    ['a caller without a profile', noProfile, false, false],
  ])('%s: read %s, edit %s', (_who, viewer, mayRead, mayEdit) => {
    expect(canViewLesson(viewer, LESSON)).toBe(mayRead);
    expect(canEditLesson(viewer, LESSON)).toBe(mayEdit);
  });

  it('a student whose profile id equals the teacher id is still not a teacher', () => {
    expect(
      canEditLesson({ profileId: 'teacher-a', isAdmin: false, isTeacher: false }, LESSON)
    ).toBe(false);
  });
});

type Result = { data: unknown; error: { message: string } | null };

function fakeClient(result: Result) {
  const calls: unknown[][] = [];
  const chain = {
    select: (...a: unknown[]) => (calls.push(['select', ...a]), chain),
    eq: (...a: unknown[]) => (calls.push(['eq', ...a]), chain),
    is: (...a: unknown[]) => (calls.push(['is', ...a]), chain),
    maybeSingle: () => Promise.resolve(result),
  };
  const client = { from: (t: string) => (calls.push(['from', t]), chain) };
  return { client: client as never, calls };
}

describe('loadLessonParties', () => {
  beforeEach(() => mockLogError.mockClear());

  it('maps the row to profile ids and skips deleted lessons', async () => {
    const { client, calls } = fakeClient({
      data: { teacher_id: 'teacher-a', student_id: 'student-a' },
      error: null,
    });
    await expect(loadLessonParties(client, 'lesson-1')).resolves.toEqual(LESSON);
    expect(calls).toEqual([
      ['from', 'lessons'],
      ['select', 'teacher_id, student_id'],
      ['eq', 'id', 'lesson-1'],
      ['is', 'deleted_at', null],
    ]);
  });

  it('returns null when the row is hidden or missing', async () => {
    const { client } = fakeClient({ data: null, error: null });
    await expect(loadLessonParties(client, 'lesson-1')).resolves.toBeNull();
    expect(mockLogError).not.toHaveBeenCalled();
  });

  it('fails closed and logs when the read errors', async () => {
    const { client } = fakeClient({ data: null, error: { message: 'boom' } });
    await expect(loadLessonParties(client, 'lesson-1')).resolves.toBeNull();
    expect(mockLogError).toHaveBeenCalledWith('lesson owner lookup failed', { error: 'boom' });
  });
});

describe('lessonEditableBy', () => {
  const found = () =>
    fakeClient({ data: { teacher_id: 'teacher-a', student_id: 'student-a' }, error: null }).client;

  it('is true for the owner and admin, false for anyone else', async () => {
    await expect(lessonEditableBy(found(), owner, 'l')).resolves.toBe(true);
    await expect(lessonEditableBy(found(), admin, 'l')).resolves.toBe(true);
    await expect(lessonEditableBy(found(), otherTeacher, 'l')).resolves.toBe(false);
    await expect(lessonEditableBy(found(), ownStudent, 'l')).resolves.toBe(false);
  });

  it('is false when the lesson is not found, even for admin', async () => {
    const { client } = fakeClient({ data: null, error: null });
    await expect(lessonEditableBy(client, admin, 'l')).resolves.toBe(false);
  });
});
