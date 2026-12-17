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
  lessons: Array.from({ length: lessonCount }, (_, i) => ({
    id: `l-${i}`,
    title: `Rozdział ${i + 1}`,
    excerpt: null,
    is_published: i !== 1,
    sort_order: i,
  })),
});

const renderPage = async () =>
  renderPolish(
    await resolveServerTree(
      await CourseDetailPage({ params: Promise.resolve({ courseId: 'c-1' }) })
    )
  );

beforeEach(() => {
  __setMockLocale('pl');
  mockRoles.mockResolvedValue({ isAdmin: false, isTeacher: true });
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
});
