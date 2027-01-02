/** Which courses on the list say how many students have them. */
import TheoryPage from './page';

const mockCourses = jest.fn();
const mockCaller = jest.fn();
const mockReaders = jest.fn();
jest.mock('./actions', () => ({ getTheoryCourses: () => mockCourses() }));
jest.mock('@/lib/getUserWithRolesSSR', () => ({ getUserWithRolesSSR: () => mockCaller() }));
jest.mock('@/lib/services/theory-course-students', () => ({
  getCourseReaders: (ids: string[]) => mockReaders(ids),
}));
jest.mock('@/lib/services/theory-progress', () => ({
  withPublishedChapterCounts: async (courses: unknown[]) => courses,
}));
jest.mock('@/components/theory', () => ({ CourseList: () => null }));

const course = (id: string, created_by: string, is_starter = false) => ({
  id,
  created_by,
  is_starter,
  is_published: true,
  lesson_count: 1,
});
const counts = async () => {
  const { courses } = (await TheoryPage()).props as {
    courses: Array<{ id: string; student_count?: number }>;
  };
  return Object.fromEntries(courses.map((c) => [c.id, c.student_count]));
};

beforeEach(() => {
  jest.clearAllMocks();
  mockCourses.mockResolvedValue([
    course('mine', 'me'),
    course('theirs', 'other'),
    course('starter', 'other', true),
  ]);
  mockReaders.mockResolvedValue(
    new Map([
      ['mine', ['s-1', 's-2']],
      ['starter', ['s-1', 'me']],
    ])
  );
});

it('a teacher sees the number on their own courses and the starter one, without themselves', async () => {
  mockCaller.mockResolvedValue({ isAdmin: false, isTeacher: true, profileId: 'me' });
  expect(await counts()).toEqual({ mine: 2, theirs: undefined, starter: 1 });
  expect(mockReaders).toHaveBeenCalledTimes(1);
  expect(mockReaders).toHaveBeenCalledWith(['mine', 'starter']);
});

it('shows no number when it cannot be read', async () => {
  mockCaller.mockResolvedValue({ isAdmin: false, isTeacher: true, profileId: 'me' });
  mockReaders.mockResolvedValue(null);
  expect(await counts()).toEqual({ mine: undefined, theirs: undefined, starter: undefined });
});

it('a student gets no numbers', async () => {
  mockCaller.mockResolvedValue({ isAdmin: false, isTeacher: false, profileId: 's-1' });
  expect(await counts()).toEqual({ mine: undefined, theirs: undefined, starter: undefined });
  expect(mockReaders).not.toHaveBeenCalled();
});
