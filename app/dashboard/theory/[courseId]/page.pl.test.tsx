/**
 * The course page in Polish, per role: header badges and actions for staff,
 * the "Zacznij od rozdziału 1" bar for students, empty and draft states.
 */
import { screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { __setMockLocale } from '@/lib/testing/__mocks__/next-intl-server';
import { renderPolish } from '@/lib/testing/intl-test-utils';
import { resolveServerTree } from '@/lib/testing/resolve-async-server-components';
import CourseNotFound from './not-found';
import CourseDetailPage from './page';

const mockGetCourse = jest.fn();
const mockRoles = jest.fn();
const mockStudents = jest.fn();
const mockAccess = jest.fn();
const mockTaught = jest.fn();
const mockIsPublished = jest.fn();
jest.mock('@/lib/services/theory-course-students', () => ({
  isPublishedCourse: (id: string) => mockIsPublished(id),
  onlyTaughtBy: (teacherId: string, students: unknown[]) => mockTaught(teacherId, students),
}));
jest.mock('@/app/dashboard/theory/actions', () => ({
  getTheoryCourse: (id: string) => mockGetCourse(id),
  getCourseAccess: () => mockAccess(),
  getStudentsList: () => mockStudents(),
  grantCourseAccess: jest.fn(),
  revokeCourseAccess: jest.fn(),
  updateTheoryCourse: jest.fn(),
  deleteTheoryCourse: jest.fn(),
}));
const mockOutline = jest.fn();
const mockProgressRows = jest.fn();
jest.mock('@/lib/services/theory-progress', () => ({
  getCourseOutline: (id: string) => mockOutline(id),
  getProgressRows: (ids: string[]) => mockProgressRows(ids),
}));
const mockCourseQuestions = jest.fn();
jest.mock('@/lib/services/theory-questions', () => ({
  getCourseQuestions: (ids: string[]) => mockCourseQuestions(ids),
}));
jest.mock('@/app/dashboard/theory/question-actions', () => ({
  answerTheoryQuestion: jest.fn(),
  askTheoryQuestion: jest.fn(),
}));
jest.mock('@/app/dashboard/theory/progress-actions', () => ({
  unlockNextTheoryChapter: jest.fn(),
}));
jest.mock('@/lib/getUserWithRolesSSR', () => ({
  getUserWithRolesSSR: () => mockRoles(),
}));
jest.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NOT_FOUND');
  },
  useRouter: () => ({ push: jest.fn(), refresh: jest.fn() }),
}));

const course = (lessonCount: number, isPublished: boolean, level = 'beginner') => ({
  title: 'Podstawy harmonii',
  description: null,
  level,
  is_published: isPublished,
  is_starter: false,
  created_by: 'author',
  lessons: Array.from({ length: lessonCount }, (_, i) => ({
    id: `l-${i}`,
    title: `Rozdział ${i + 1}`,
    excerpt: null,
    is_published: i !== 1,
    sort_order: i,
  })),
});

/** What the outline function returns to a student: published chapters with their state. */
const outline = (count: number, finished = 0) =>
  Array.from({ length: count }, (_, i) => ({
    lesson_id: `l-${i}`,
    title: `Rozdział ${i + 1}`,
    excerpt: null,
    sort_order: i,
    is_open: i <= finished,
    has_row: i <= finished && finished > 0,
    completed_at: i < finished ? '2026-12-21T10:00:00Z' : null,
  }));

const renderPage = async () =>
  renderPolish(
    await resolveServerTree(
      await CourseDetailPage({ params: Promise.resolve({ courseId: 'c-1' }) })
    )
  );

beforeEach(() => {
  __setMockLocale('pl');
  mockRoles.mockResolvedValue({ isAdmin: false, isTeacher: true, profileId: 'author' });
  mockOutline.mockResolvedValue([]);
  mockProgressRows.mockResolvedValue([]);
  mockCourseQuestions.mockResolvedValue([]);
  mockStudents.mockResolvedValue([]);
  mockAccess.mockResolvedValue([]);
  mockTaught.mockResolvedValue([]);
});
afterEach(() => __setMockLocale('en'));

describe('a course that cannot be read (pl)', () => {
  beforeEach(() => mockGetCourse.mockResolvedValue(null));

  it('tells a student that a published course was not given to them', async () => {
    mockRoles.mockResolvedValue({ isAdmin: false, isTeacher: false, isStudent: true });
    mockIsPublished.mockResolvedValue(true);
    await renderPage();
    expect(mockIsPublished).toHaveBeenCalledWith('c-1');
    expect(screen.getByText('Ten kurs nie jest dla Ciebie dostępny')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Wróć do teorii' })).toHaveAttribute(
      'href',
      '/dashboard/theory'
    );
  });

  it.each([
    ['a student, when there is no such course', { isTeacher: false, isStudent: true }, false],
    ['a teacher', { isTeacher: true, isStudent: false }, true],
  ])('is not found for %s', async (_who, roles, isPublished) => {
    mockRoles.mockResolvedValue({ isAdmin: false, profileId: 'p', ...roles });
    mockIsPublished.mockResolvedValue(isPublished);
    await expect(renderPage()).rejects.toThrow('NOT_FOUND');
  });

  it('the not-found page speaks of a course and leads back to the list', () => {
    renderPolish(<CourseNotFound />);
    expect(screen.getByText('Nie ma takiego kursu')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Wróć do teorii' })).toBeInTheDocument();
  });
});

describe('course detail page (pl)', () => {
  it('translates the header, counts and teacher actions', async () => {
    mockGetCourse.mockResolvedValue(course(8, true));
    await renderPage();
    expect(screen.getByText('← Teoria')).toBeInTheDocument();
    expect(screen.getByText('8 rozdziałów')).toBeInTheDocument();
    expect(screen.getByText('Opublikowany')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Edytuj' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Więcej działań' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Rozdział' })).toBeInTheDocument();
    expect(screen.getByText('Początkujący')).toBeInTheDocument();
    expect(screen.getByText('Dostęp uczniów')).toBeInTheDocument();
  });

  it('marks draft chapters and the draft course in words for staff', async () => {
    mockGetCourse.mockResolvedValue(course(3, false));
    await renderPage();
    // the course badge and chapter 2
    expect(screen.getAllByText('Szkic')).toHaveLength(2);
  });

  it('shows the empty state with an add-chapter button for staff', async () => {
    mockGetCourse.mockResolvedValue(course(0, false));
    await renderPage();
    expect(screen.getByText('Brak rozdziałów.')).toBeInTheDocument();
    expect(screen.getByText('Dodaj pierwszy rozdział')).toBeInTheDocument();
    expect(screen.getByText('0 rozdziałów')).toBeInTheDocument();
  });

  it('gives a student no staff controls, no draft markers and a start button', async () => {
    mockRoles.mockResolvedValue({ isAdmin: false, isTeacher: false });
    mockGetCourse.mockResolvedValue(course(3, true));
    mockOutline.mockResolvedValue(outline(3));
    await renderPage();
    expect(screen.queryByRole('link', { name: 'Edytuj' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Więcej działań' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Rozdział' })).not.toBeInTheDocument();
    expect(screen.queryByText('Dostęp uczniów')).not.toBeInTheDocument();
    expect(screen.queryByText('Szkic')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Zacznij od rozdziału 1' })).toHaveAttribute(
      'href',
      '/dashboard/theory/c-1/l-0'
    );
  });

  it('gives a student without chapters no start button and no add button', async () => {
    mockRoles.mockResolvedValue({ isAdmin: false, isTeacher: false });
    mockGetCourse.mockResolvedValue(course(0, true));
    await renderPage();
    expect(screen.getByText('Brak rozdziałów.')).toBeInTheDocument();
    expect(screen.queryByText('Dodaj pierwszy rozdział')).not.toBeInTheDocument();
    expect(screen.queryByText('Zacznij od rozdziału 1')).not.toBeInTheDocument();
  });

  it('shows a student their place: finished, current and locked chapters, and where to resume', async () => {
    mockRoles.mockResolvedValue({ isAdmin: false, isTeacher: false });
    mockGetCourse.mockResolvedValue(course(1, true));
    mockOutline.mockResolvedValue(outline(4, 2));
    await renderPage();
    expect(screen.getByText('4 rozdziały')).toBeInTheDocument();
    expect(screen.getAllByText('Ukończony')).toHaveLength(2);
    expect(screen.getAllByText('Zamknięty')).toHaveLength(1);
    expect(screen.getByText('Kontynuuj: rozdział 3')).toBeInTheDocument();
    expect(screen.getByText('Ukończone rozdziały: 2 z 4')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Wznów' })).toHaveAttribute(
      'href',
      '/dashboard/theory/c-1/l-2'
    );
    // a locked chapter is named but is not a link
    expect(screen.getByText('Rozdział 4')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Rozdział 4/ })).not.toBeInTheDocument();
    expect(screen.queryByText('Zacznij od rozdziału 1')).not.toBeInTheDocument();
  });

  it("shows the teacher each student's progress", async () => {
    mockGetCourse.mockResolvedValue(course(3, true));
    mockProgressRows.mockResolvedValue([]);
    await renderPage();
    expect(mockProgressRows).toHaveBeenCalledWith(['l-0', 'l-1', 'l-2']);
    expect(mockOutline).not.toHaveBeenCalled();
  });

  it('shows the teacher the questions asked under the chapters, unanswered first', async () => {
    mockGetCourse.mockResolvedValue(course(2, true));
    mockCourseQuestions.mockResolvedValue([
      {
        id: 'q-1',
        lesson_id: 'l-1',
        profile_id: 'p-1',
        body: 'Jak trzymać kostkę?',
        answer: null,
        answered_at: null,
        created_at: '2026-12-21T10:00:00Z',
        student: { full_name: 'Anna Kowalska' },
      },
    ]);
    await renderPage();
    expect(mockCourseQuestions).toHaveBeenCalledWith(['l-0', 'l-1']);
    expect(screen.getByText('Pytania uczniów')).toBeInTheDocument();
    expect(screen.getByText('1 pytanie bez odpowiedzi')).toBeInTheDocument();
    expect(screen.getByText('Jak trzymać kostkę?')).toBeInTheDocument();
    expect(screen.getByText('Anna Kowalska')).toBeInTheDocument();
  });

  it('hides the questions card from a teacher who is not the author', async () => {
    mockRoles.mockResolvedValue({ isAdmin: false, isTeacher: true, profileId: 'other' });
    mockGetCourse.mockResolvedValue(course(2, true));
    await renderPage();
    expect(mockCourseQuestions).not.toHaveBeenCalled();
    expect(screen.queryByText('Pytania uczniów')).not.toBeInTheDocument();
    // nor anything that writes to the course
    expect(screen.queryByText('Dostęp uczniów')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Edytuj' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Więcej działań' })).not.toBeInTheDocument();
  });

  it("tells a teacher that somebody else's course is only for reading", async () => {
    mockRoles.mockResolvedValue({ isAdmin: false, isTeacher: true, profileId: 'other' });
    mockGetCourse.mockResolvedValue(course(2, true));
    await renderPage();
    expect(
      screen.getByText('Kurs innego nauczyciela: możesz go czytać, ale nie zmieniać.')
    ).toBeInTheDocument();
    expect(screen.queryByText('Startowy')).not.toBeInTheDocument();
  });

  it('lets a teacher give the starter course to the students they teach, without editing it', async () => {
    const all = [
      { id: 's-1', full_name: 'Anna Kowalska', email: 'a@example.com' },
      { id: 's-2', full_name: 'Jan Dawny', email: 'j@example.com' },
    ];
    mockRoles.mockResolvedValue({ isAdmin: false, isTeacher: true, profileId: 'other' });
    mockGetCourse.mockResolvedValue({ ...course(2, true), is_starter: true });
    mockStudents.mockResolvedValue(all);
    mockTaught.mockResolvedValue([all[0]]);
    await renderPage();
    expect(mockTaught).toHaveBeenCalledWith('other', all);
    expect(screen.getByText('Startowy')).toBeInTheDocument();
    expect(
      screen.getByText('Gotowy kurs, który możesz dać swoim uczniom. Treści nie da się zmienić.')
    ).toBeInTheDocument();
    expect(screen.getByText('Dostęp uczniów')).toBeInTheDocument();
    expect(screen.getByText('Pytania uczniów')).toBeInTheDocument();
    expect(mockProgressRows).toHaveBeenCalledWith(['l-0', 'l-1']);
    expect(screen.queryByRole('link', { name: 'Edytuj' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Więcej działań' })).not.toBeInTheDocument();
  });

  it('leaves a teacher who also takes the starter course out of their own list', async () => {
    const row = (id: string, name: string) => ({
      id: `a-${id}`,
      profile_id: id,
      granted_at: '2026-12-31',
      user: { id, full_name: name, email: `${id}@example.com` },
    });
    mockRoles.mockResolvedValue({ isAdmin: false, isTeacher: true, profileId: 'other' });
    mockGetCourse.mockResolvedValue({ ...course(2, true), is_starter: true });
    mockAccess.mockResolvedValue([row('other', 'Ola Ucząca'), row('s-1', 'Anna Kowalska')]);
    await renderPage();
    expect(screen.getByText('Anna Kowalska')).toBeInTheDocument();
    expect(screen.queryByText('Ola Ucząca')).not.toBeInTheDocument();
  });

  it('says so when the teacher has no students to give the starter course to', async () => {
    mockRoles.mockResolvedValue({ isAdmin: false, isTeacher: true, profileId: 'other' });
    mockGetCourse.mockResolvedValue({ ...course(2, true), is_starter: true });
    await renderPage();
    expect(screen.getByText('Nie masz jeszcze uczniów.')).toBeInTheDocument();
  });

  it("shows an admin the questions of somebody else's course", async () => {
    mockRoles.mockResolvedValue({ isAdmin: true, isTeacher: false, profileId: 'other' });
    mockGetCourse.mockResolvedValue(course(2, true));
    await renderPage();
    expect(mockCourseQuestions).toHaveBeenCalledWith(['l-0', 'l-1']);
    expect(screen.getByText('Pytania uczniów')).toBeInTheDocument();
    // and everything the author has
    expect(screen.getByText('Dostęp uczniów')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Edytuj' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Więcej działań' })).toBeInTheDocument();
  });

  it('gives a student no list of questions on the course page', async () => {
    mockRoles.mockResolvedValue({ isAdmin: false, isTeacher: false, isStudent: true });
    mockGetCourse.mockResolvedValue(course(2, true));
    await renderPage();
    expect(mockCourseQuestions).not.toHaveBeenCalled();
    expect(screen.queryByText('Pytania uczniów')).not.toBeInTheDocument();
  });
});
