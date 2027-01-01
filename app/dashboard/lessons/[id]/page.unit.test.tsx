/**
 * The detail page renders a lesson only for admin, the lesson's teacher and
 * the lesson's student — even when the query returns the row (second layer
 * over RLS). Real database: lib/access/lesson-access.rls.test.ts.
 */
import LessonDetailPage from './page';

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
const mockDetail = jest.fn();
jest.mock('@/lib/services/lesson-detail-queries', () => ({
  getLessonDetail: () => mockDetail(),
  getLessonAssignments: async () => [],
  getLessonContinuity: async () => [],
  getLessonHistory: async () => [],
  getLessonSongHistory: async () => ({}),
}));
jest.mock('@/lib/services/lesson-form-data', () => ({ getSongOptions: async () => [] }));
jest.mock('@/lib/services/lesson-transcript-queries', () => ({
  getLessonTranscript: async () => null,
}));
jest.mock('@/components/lessons/LessonDetail', () => ({ LessonDetail: () => null }));

const LESSON = { teacherId: 'teacher-a', studentId: 'student-a', songs: [], scheduledAt: '' };
const as = (profileId: string, isAdmin = false, isTeacher = false) => ({
  user: { id: 'auth' },
  profileId,
  isAdmin,
  isTeacher,
});
const render = () => LessonDetailPage({ params: Promise.resolve({ id: 'lesson-1' }) });

describe('LessonDetailPage owner check', () => {
  beforeEach(() => mockDetail.mockResolvedValue(LESSON));

  it.each([
    ['admin', as('admin-1', true)],
    ['the lesson teacher', as('teacher-a', false, true)],
    ['the lesson student', as('student-a')],
  ])('renders for %s', async (_who, user) => {
    mockUser.mockResolvedValue(user);
    await expect(render()).resolves.toBeTruthy();
  });

  it.each([
    ['another teacher', as('teacher-b', false, true)],
    ['another student', as('student-b')],
  ])('is not found for %s', async (_who, user) => {
    mockUser.mockResolvedValue(user);
    await expect(render()).rejects.toBe(NOT_FOUND);
  });

  it('is not found when the lesson does not exist', async () => {
    mockUser.mockResolvedValue(as('admin-1', true));
    mockDetail.mockResolvedValue(null);
    await expect(render()).rejects.toBe(NOT_FOUND);
  });

  it('sends a signed-out visitor to sign in', async () => {
    mockUser.mockResolvedValue({ user: null });
    await expect(render()).rejects.toThrow(
      'redirect:/sign-in?redirect=/dashboard/lessons/lesson-1'
    );
  });
});
