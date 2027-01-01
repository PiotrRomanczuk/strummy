/**
 * Every teacher passes the role check; only the lesson's own teacher and admin
 * get the edit form (second layer over RLS). Real database:
 * lib/access/lesson-access.rls.test.ts.
 */
import EditLessonPage from './page';

jest.mock('@/app/design-tokens.css', () => ({}));
jest.mock('next/font/google', () => {
  const font = () => ({ variable: 'font' });
  return { Fraunces: font, Geist: font, Geist_Mono: font };
});
const NOT_FOUND = new Error('NEXT_NOT_FOUND');
jest.mock('next/navigation', () => ({
  notFound: () => {
    throw NOT_FOUND;
  },
  redirect: (to: string) => {
    throw new Error(`redirect:${to}`);
  },
}));
const mockUser = jest.fn();
jest.mock('@/lib/getUserWithRolesSSR', () => ({ getUserWithRolesSSR: () => mockUser() }));
const mockLesson = jest.fn();
jest.mock('@/lib/services/lesson-form-data', () => ({
  getLessonForEdit: () => mockLesson(),
  getSongOptions: async () => [],
  getStudentOptions: async () => [],
}));
jest.mock('@/components/lessons/form/LessonForm', () => ({ LessonForm: () => null }));

const LESSON = { id: 'lesson-1', teacherId: 'teacher-a', studentId: 'student-a', songIds: [] };
const as = (profileId: string, isAdmin = false, isTeacher = false) => ({
  user: { id: 'auth' },
  profileId,
  isAdmin,
  isTeacher,
});
const render = () => EditLessonPage({ params: Promise.resolve({ id: 'lesson-1' }) });

describe('EditLessonPage owner check', () => {
  beforeEach(() => mockLesson.mockResolvedValue(LESSON));

  it.each([
    ['admin', as('admin-1', true)],
    ['the lesson teacher', as('teacher-a', false, true)],
  ])('renders the form for %s', async (_who, user) => {
    mockUser.mockResolvedValue(user);
    await expect(render()).resolves.toBeTruthy();
  });

  it("is not found for another teacher's lesson", async () => {
    mockUser.mockResolvedValue(as('teacher-b', false, true));
    await expect(render()).rejects.toBe(NOT_FOUND);
  });

  it('is not found when the lesson does not exist', async () => {
    mockUser.mockResolvedValue(as('admin-1', true));
    mockLesson.mockResolvedValue(null);
    await expect(render()).rejects.toBe(NOT_FOUND);
  });

  it('sends a student to the read-only page', async () => {
    mockUser.mockResolvedValue(as('student-a'));
    await expect(render()).rejects.toThrow('redirect:/dashboard/lessons/lesson-1');
  });
});
