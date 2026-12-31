/**
 * The course page in Polish, per role: header badges and actions for staff,
 * the "Zacznij od rozdziału 1" bar for students, empty and draft states.
 */
import { screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { __setMockLocale } from '@/lib/testing/__mocks__/next-intl-server';
import { renderPolish } from '@/lib/testing/intl-test-utils';
import { resolveServerTree } from '@/lib/testing/resolve-async-server-components';
import CourseDetailPage from './page';

const mockGetCourse = jest.fn();
const mockRoles = jest.fn();
jest.mock('@/app/dashboard/theory/actions', () => ({
  getTheoryCourse: (id: string) => mockGetCourse(id),
  getCourseAccess: jest.fn(async () => []),
  getStudentsList: jest.fn(async () => []),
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
  notFound: jest.fn(),
  useRouter: () => ({ push: jest.fn(), refresh: jest.fn() }),
}));

const course = (lessonCount: number, isPublished: boolean, level = 'beginner') => ({
  title: 'Podstawy harmonii',
  description: null,
  level,
  is_published: isPublished,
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
});
afterEach(() => __setMockLocale('en'));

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
