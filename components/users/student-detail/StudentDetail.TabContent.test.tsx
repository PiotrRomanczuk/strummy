import { fireEvent, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import type {
  StudentRecentLesson,
  StudentRepertoireRow,
} from '@/lib/services/student-detail-queries';
import type { PracticeSessionRow } from '@/lib/services/student-health-queries';
import { renderPolish } from '@/lib/testing/intl-test-utils';

jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh: jest.fn() }) }));
jest.mock('@/app/actions/repertoire', () => ({ updateRepertoireEntryAction: jest.fn() }));

import { LessonsCard } from './StudentDetail.Lessons';
import { PracticeLogCard } from './practice/StudentDetail.PracticeLog';
import { StudentDetailRepertoire } from './StudentDetail.Repertoire';

const lesson = (o: Partial<StudentRecentLesson> = {}): StudentRecentLesson => ({
  id: 'l1',
  scheduledAt: '2026-12-08T12:00:00Z',
  status: 'scheduled',
  title: 'Intro',
  ...o,
});

const row = (i: number, o: Partial<StudentRepertoireRow> = {}): StudentRepertoireRow => ({
  id: `r${i}`,
  songId: `s${i}`,
  songTitle: `Song ${i}`,
  songAuthor: 'Oasis',
  status: 'started',
  totalPracticeMinutes: 95,
  lastPracticedAt: null,
  addedByStudent: false,
  ...o,
});

describe('LessonsCard', () => {
  it('shows the empty state with a schedule link for staff', () => {
    renderPolish(<LessonsCard lessons={[]} studentId="s 1" canEdit />);
    expect(screen.getByText('Brak lekcji.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Zaplanuj pierwszą lekcję/ })).toHaveAttribute(
      'href',
      '/dashboard/lessons/new?studentId=s%201'
    );
  });

  it('shows the empty state without any link for the student', () => {
    renderPolish(<LessonsCard lessons={[]} studentId="s1" />);
    expect(screen.getByText('Brak lekcji.')).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('lists a row with title fallback and a status badge', () => {
    renderPolish(
      <LessonsCard
        lessons={[lesson({ title: null, status: 'completed' })]}
        studentId="s1"
        canEdit
      />
    );
    expect(screen.getByText('Lekcja bez tytułu')).toBeInTheDocument();
    expect(screen.getByText('Zakończona')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Zaplanuj lekcję/ })).toBeInTheDocument();
  });
});

describe('StudentDetailRepertoire', () => {
  it('staff get a stage select and the student-picked badge', () => {
    renderPolish(
      <StudentDetailRepertoire
        repertoire={[row(1, { addedByStudent: true })]}
        studentId="s1"
        canEdit
      />
    );
    expect(screen.getByRole('combobox')).toBeInTheDocument();
    expect(screen.getByTestId('student-picked-badge')).toBeInTheDocument();
    expect(screen.getByText('Oasis · 1h 35m')).toBeInTheDocument();
  });

  it('the student sees the stage as a read-only badge', () => {
    renderPolish(<StudentDetailRepertoire repertoire={[row(1)]} studentId="s1" canEdit={false} />);
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.getByText('Rozpoczęty')).toBeInTheDocument();
  });

  it('shows 12 songs and expands on "show all"', () => {
    const songs = Array.from({ length: 14 }, (_, i) => row(i + 1));
    renderPolish(<StudentDetailRepertoire repertoire={songs} studentId="s1" canEdit={false} />);
    expect(screen.queryByText('Song 13')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Pokaż wszystkie (14)' }));
    expect(screen.getByText('Song 14')).toBeInTheDocument();
  });

  it('empty state offers the import link to staff only', () => {
    const { unmount } = renderPolish(
      <StudentDetailRepertoire repertoire={[]} studentId="s1" canEdit />
    );
    expect(screen.getByRole('link', { name: /Importuj utwory/ })).toHaveAttribute(
      'href',
      '/dashboard/users/s1/import'
    );
    unmount();
    renderPolish(<StudentDetailRepertoire repertoire={[]} studentId="s1" canEdit={false} />);
    expect(screen.getByText('Brak przypisanych utworów.')).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});

describe('PracticeLogCard', () => {
  it('shows the empty state', () => {
    renderPolish(<PracticeLogCard sessions={[]} />);
    expect(screen.getByText('Brak zarejestrowanych ćwiczeń.')).toBeInTheDocument();
  });

  it('uses "free practice" when a session has no song', () => {
    const session = {
      id: 'p1',
      createdAt: '2026-11-20T10:00:00Z',
      songTitle: null,
      notes: 'wolno',
      durationMinutes: 15,
    } as PracticeSessionRow;
    renderPolish(<PracticeLogCard sessions={[session]} />);
    expect(screen.getByText('Ćwiczenia dowolne')).toBeInTheDocument();
    expect(screen.getByText('15m')).toBeInTheDocument();
  });
});
