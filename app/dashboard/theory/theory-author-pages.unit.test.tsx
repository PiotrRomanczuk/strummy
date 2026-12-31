/**
 * The pages that write to a course: a teacher who is not its author is sent back
 * to reading it, the author stays.
 */
import EditCoursePage from './[courseId]/edit/page';
import NewLessonPage from './[courseId]/new/page';
import EditLessonPage from './[courseId]/[lessonId]/edit/page';

const mockRoles = jest.fn();
jest.mock('@/lib/getUserWithRolesSSR', () => ({ getUserWithRolesSSR: () => mockRoles() }));
jest.mock('@/app/dashboard/theory/actions', () => ({
  getTheoryCourse: async () => ({ id: 'c1', title: 'Course', created_by: 'author' }),
  getTheoryLesson: async () => ({ id: 'l1', title: 'Chapter', content: '', course_id: 'c1' }),
}));
jest.mock('next/navigation', () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
  notFound: () => {
    throw new Error('NOT_FOUND');
  },
}));
jest.mock('@/components/theory', () => ({
  CourseForm: () => null,
  TheoryLessonForm: () => null,
}));

const teacher = (profileId: string) => ({ isAdmin: false, isTeacher: true, profileId });
const params = Promise.resolve({ courseId: 'c1', lessonId: 'l1' });

describe.each([
  ['edit course', () => EditCoursePage({ params }), '/dashboard/theory/c1'],
  ['new chapter', () => NewLessonPage({ params }), '/dashboard/theory/c1'],
  ['edit chapter', () => EditLessonPage({ params }), '/dashboard/theory/c1/l1'],
])('%s', (_name, open, back) => {
  it('sends another teacher back to the course', async () => {
    mockRoles.mockResolvedValue(teacher('someone-else'));
    await expect(open()).rejects.toThrow(new Error(`REDIRECT:${back}`));
  });

  it('opens for the author and for an admin', async () => {
    mockRoles.mockResolvedValue(teacher('author'));
    await expect(open()).resolves.toBeTruthy();
    mockRoles.mockResolvedValue({ isAdmin: true, isTeacher: false, profileId: 'admin' });
    await expect(open()).resolves.toBeTruthy();
  });
});
