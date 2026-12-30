/** What the new assignment page hands to the form: templates, and the lesson it was opened from. */
import { getAssignmentTemplates } from '@/lib/services/assignment-template-queries';

import { AssignmentCreate } from '@/components/assignments/create/AssignmentCreate';
import { getAssignmentLesson } from '@/lib/services/assignment-lesson';
import { getNextLessonDays } from '@/lib/services/next-lesson-days';
import { renderToStaticMarkup } from 'react-dom/server';

import NewAssignmentPage from './page';

const mockFlags = { extras: false };
jest.mock('@/lib/config/features', () => ({
  ...jest.requireActual('@/lib/config/features'),
  get SHOW_ASSIGNMENT_EXTRAS() {
    return mockFlags.extras;
  },
}));
jest.mock('@/app/design-tokens.css', () => ({}), { virtual: true });
jest.mock('@/components/shared/fonts.constants', () => ({ themeFontClass: '' }));
jest.mock('@/components/assignments/create/AssignmentCreate', () => ({
  AssignmentCreate: jest.fn(() => null),
}));
jest.mock('@/lib/services/assignment-lesson', () => ({ getAssignmentLesson: jest.fn() }));
jest.mock('@/lib/services/next-lesson-days', () => ({ getNextLessonDays: jest.fn() }));
jest.mock('@/lib/getUserWithRolesSSR', () => ({
  getUserWithRolesSSR: async () => ({
    user: { id: 'u1' },
    profileId: 'p1',
    isAdmin: false,
    isTeacher: true,
  }),
}));
jest.mock('@/lib/services/lesson-form-data', () => ({
  getSongOptions: async () => [],
  getStudentOptions: async () => [{ id: 's1', name: 'Emma', email: null }],
}));
jest.mock('@/lib/services/assignment-template-queries', () => ({
  getAssignmentTemplates: jest.fn(async () => []),
}));

it.each([
  [false, 0],
  [true, 1],
])('extras %s: %i template queries', async (isOn, times) => {
  mockFlags.extras = isOn;
  jest.mocked(getAssignmentTemplates).mockClear();
  await NewAssignmentPage({ searchParams: Promise.resolve({}) });
  expect(getAssignmentTemplates).toHaveBeenCalledTimes(times);
});

describe('opened from a lesson', () => {
  const LESSON_ID = '623e4567-e89b-12d3-a456-426614174555';
  const mockLesson = jest.mocked(getAssignmentLesson);
  const formProps = async (params: Record<string, string>) => {
    jest.mocked(AssignmentCreate).mockClear();
    renderToStaticMarkup(await NewAssignmentPage({ searchParams: Promise.resolve(params) }));
    return jest.mocked(AssignmentCreate).mock.calls[0][0];
  };
  beforeEach(() => mockLesson.mockReset());

  it('hands over the lesson with its student', async () => {
    mockLesson.mockResolvedValue({ id: LESSON_ID, studentId: 's1' });
    expect((await formProps({ lessonId: LESSON_ID })).lesson).toEqual({
      id: LESSON_ID,
      studentId: 's1',
    });
    const viewer = { profileId: 'p1', isAdmin: false, isTeacher: true };
    expect(mockLesson).toHaveBeenCalledWith(viewer, LESSON_ID);
  });

  it.each([
    ['not theirs or gone', undefined],
    ['with a student they no longer teach', { id: LESSON_ID, studentId: 's9' }],
  ])('drops a lesson that is %s', async (_what, found) => {
    mockLesson.mockResolvedValue(found);
    expect((await formProps({ lessonId: LESSON_ID })).lesson).toBeUndefined();
  });

  it("suggests the days of the students' next lessons, counted from this lesson", async () => {
    const days = { s1: '2027-01-11' };
    jest.mocked(getNextLessonDays).mockResolvedValue(days);
    expect((await formProps({ lessonId: LESSON_ID })).nextLessonDays).toEqual(days);
    expect(getNextLessonDays).toHaveBeenLastCalledWith(LESSON_ID);
  });

  it('still preselects a plain ?studentId=', async () => {
    expect((await formProps({ studentId: 's1' })).defaultStudentId).toBe('s1');
  });
});
