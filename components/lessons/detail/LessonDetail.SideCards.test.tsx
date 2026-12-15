/**
 * Right column of the lesson detail in Polish (design v2 1a): info, homework
 * and continuity cards, plus the plural of the quick-assign button.
 */
import { screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';

import { __setMockLocale } from '@/lib/testing/__mocks__/next-intl-server';
import { renderPolish, renderServerTree } from '@/lib/testing/intl-test-utils';
import type {
  ContinuityLesson,
  LessonAssignment,
  LessonDetail,
} from '@/lib/services/lesson-detail-queries';

import { LessonAssignmentsCard } from './LessonDetail.Assignments';
import { LessonContinuityCard } from './LessonDetail.Continuity';
import { LessonInfoCard } from './LessonDetail.Info';
import { LessonQuickAssignAll } from './LessonDetail.QuickAssignAll';

jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh: jest.fn() }) }));
jest.mock('@/app/dashboard/lessons/actions', () => ({ bulkAssignSongsFromLesson: jest.fn() }));

beforeEach(() => __setMockLocale('pl'));
afterEach(() => __setMockLocale('en'));

const lesson = {
  scheduledAt: '2026-12-01T16:00:00.000Z',
  durationMinutes: 45,
  format: 'in_person',
  studentId: 'student-1',
  studentLevel: 'intermediate',
  lessonTeacherNumber: 23,
} as LessonDetail;

const renderInfo = (canLinkStudent: boolean, overrides: Partial<LessonDetail> = {}) =>
  renderServerTree(
    <LessonInfoCard
      lesson={{ ...lesson, ...overrides }}
      studentDisplay="Marek Nowak"
      counterpartFirstName="Marek"
      canLinkStudent={canLinkStudent}
    />
  );

describe('LessonInfoCard (pl)', () => {
  it('shows the Polish date, format, level and number', async () => {
    await renderInfo(true);
    expect(screen.getByText(/wtorek, 1 grudnia 2026/)).toBeInTheDocument();
    expect(screen.getByText('Stacjonarnie')).toBeInTheDocument();
    expect(screen.getByText(/Średnio zaawansowany/)).toBeInTheDocument();
    expect(screen.getByText('Lekcja #23 z Marek')).toBeInTheDocument();
  });

  it('shows "Rozmowa wideo" for a video lesson', async () => {
    await renderInfo(true, { format: 'video' });
    expect(screen.getByText('Rozmowa wideo')).toBeInTheDocument();
  });

  it('links the student for staff only', async () => {
    const { unmount } = await renderInfo(true);
    expect(screen.getByRole('link', { name: 'Marek Nowak' })).toHaveAttribute(
      'href',
      '/dashboard/users/student-1'
    );
    unmount();
    await renderInfo(false);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.getByText('Marek Nowak')).toBeInTheDocument();
  });
});

const assignment = (overrides: Partial<LessonAssignment> = {}): LessonAssignment => ({
  id: 'a1',
  title: 'Pająk 5 min dziennie',
  dueDate: '2026-12-08T10:00:00.000Z',
  status: 'completed',
  ...overrides,
});

describe('LessonAssignmentsCard (pl)', () => {
  it('shows the empty state', async () => {
    await renderServerTree(<LessonAssignmentsCard assignments={[]} canEdit={false} />);
    expect(screen.getByText('Brak zadań domowych przypisanych do tej lekcji.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: '+ Dodaj' })).not.toBeInTheDocument();
  });

  it('lists rows with a Polish due date and the add link for editors', async () => {
    await renderServerTree(
      <LessonAssignmentsCard assignments={[assignment()]} canEdit studentId="student-1" />
    );
    expect(screen.getByText('Zadania · 1')).toBeInTheDocument();
    expect(screen.getByText('Termin 8 gru')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Pająk 5 min dziennie/ })).toHaveAttribute(
      'href',
      '/dashboard/assignments/a1'
    );
    expect(screen.getByRole('link', { name: '+ Dodaj' })).toBeInTheDocument();
  });
});

const songs = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ id: `s${i}`, title: `Utwór ${i}` }));

describe('LessonQuickAssignAll (pl plural)', () => {
  it.each([
    [1, 'Szybko zadaj utwór z tej lekcji'],
    [2, 'Szybko zadaj oba utwory z tej lekcji'],
    [3, 'Szybko zadaj wszystkie 3 utwory z tej lekcji'],
    [5, 'Szybko zadaj wszystkie 5 utworów z tej lekcji'],
  ])('for %i songs reads "%s"', (count, label) => {
    renderPolish(<LessonQuickAssignAll lessonId="l1" studentId="s1" songs={songs(count)} />);
    expect(screen.getByRole('button', { name: label })).toBeInTheDocument();
  });
});

const past = (overrides: Partial<ContinuityLesson>): ContinuityLesson => ({
  id: 'p1',
  lessonTeacherNumber: 22,
  scheduledAt: '2026-11-24T16:00:00.000Z',
  title: 'Bicie w Wonderwall',
  notes: null,
  status: 'COMPLETED',
  ...overrides,
});

describe('LessonContinuityCard (pl)', () => {
  it('shows the empty state', async () => {
    await renderServerTree(<LessonContinuityCard lessons={[]} counterpartFirstName="Marek" />);
    expect(screen.getByText('Brak wcześniejszych lekcji z Marek.')).toBeInTheDocument();
  });

  it('lists #n · date · title, at most three, and greys out a cancelled one', async () => {
    await renderServerTree(
      <LessonContinuityCard
        counterpartFirstName="Marek"
        lessons={[
          past({}),
          past({ id: 'p2', lessonTeacherNumber: 21, status: 'CANCELLED', title: 'Ukryty' }),
          past({ id: 'p3', lessonTeacherNumber: 20, title: 'Akordy otwarte' }),
          past({ id: 'p4', lessonTeacherNumber: 19, title: 'Czwarta' }),
        ]}
      />
    );
    expect(screen.getByText('Poprzednie lekcje z Marek')).toBeInTheDocument();
    expect(screen.getByText('#22 · 24 lis')).toBeInTheDocument();
    expect(screen.getAllByRole('link')).toHaveLength(3);
    const cancelled = screen.getByRole('link', { name: /#21/ });
    expect(within(cancelled).getByText('Odwołana')).toBeInTheDocument();
    expect(cancelled).toHaveClass('text-[var(--ink-4)]');
    expect(screen.queryByText('Czwarta')).not.toBeInTheDocument();
  });
});
