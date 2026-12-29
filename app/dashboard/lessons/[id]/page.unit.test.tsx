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
/** Which of the optional queries the page ran. */
const mockQueried: string[] = [];
const mockExtra = async (name: string, value: unknown) => {
  mockQueried.push(name);
  return value;
};
jest.mock('@/lib/config/features', () => ({ SHOW_LESSON_EXTRAS: false }));
const features = jest.requireMock('@/lib/config/features') as { SHOW_LESSON_EXTRAS: boolean };
jest.mock('@/lib/services/lesson-detail-queries', () => ({
  getLessonDetail: () => mockDetail(),
  getLessonAssignments: async () => [],
  getLessonContinuity: () => mockExtra('continuity', []),
  getLessonHistory: () => mockExtra('history', []),
  getLessonSongHistory: () => mockExtra('songHistory', {}),
}));
jest.mock('@/lib/services/lesson-form-data', () => ({ getSongOptions: async () => [] }));
jest.mock('@/lib/services/lesson-transcript-queries', () => ({
  getLessonTranscript: () => mockExtra('transcript', null),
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

describe('LessonDetailPage extras (SHOW_LESSON_EXTRAS)', () => {
  type Page = { props: { children: { props: Record<string, unknown> } } };
  const propsOf = async () => ((await render()) as unknown as Page).props.children.props;

  beforeEach(() => {
    mockDetail.mockResolvedValue(LESSON);
    mockQueried.length = 0;
  });
  afterEach(() => {
    features.SHOW_LESSON_EXTRAS = false;
  });

  it.each([
    ['teacher', as('teacher-a', false, true)],
    ['student', as('student-a')],
  ])('off: the %s gets none of them and nothing is queried', async (_who, user) => {
    mockUser.mockResolvedValue(user);
    expect(await propsOf()).toMatchObject({
      continuity: null,
      history: [],
      songHistory: {},
      transcript: null,
    });
    expect(mockQueried).toEqual([]);
  });

  it('on: the teacher gets all, the student neither change history nor transcript', async () => {
    features.SHOW_LESSON_EXTRAS = true;
    mockUser.mockResolvedValue(as('teacher-a', false, true));
    expect((await propsOf()).continuity).toEqual([]);
    expect(mockQueried).toEqual(['continuity', 'history', 'songHistory', 'transcript']);

    mockQueried.length = 0;
    mockUser.mockResolvedValue(as('student-a'));
    await render();
    expect(mockQueried).toEqual(['continuity', 'songHistory']);
  });
});
