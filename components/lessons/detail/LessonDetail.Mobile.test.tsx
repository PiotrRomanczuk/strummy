/**
 * Component tests: LessonDetailMobile — the phone lesson page (design v2 1d/1e).
 * Staff change a song's stage, open the "⋯" menu and finish the lesson; the
 * student sees the same page with no edit action at all.
 */
import React from 'react';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';

import type { LessonDetail, LessonHistoryEntry } from '@/lib/services/lesson-detail-queries';

const updateLessonSongStatusMock = jest.fn();
jest.mock('@/app/dashboard/lessons/actions', () => ({
  updateLessonSongStatus: (...args: unknown[]) => updateLessonSongStatusMock(...args),
  updateLessonSongNotes: jest.fn(),
  updateLessonSongs: jest.fn(),
  quickAssignSongFromLesson: jest.fn(),
}));

const refreshMock = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), refresh: refreshMock }),
}));

import { renderServerTree } from '@/lib/testing/intl-test-utils';
import { LessonDetailMobile } from './LessonDetail.Mobile';

const makeLesson = (overrides: Partial<LessonDetail> = {}): LessonDetail => ({
  id: 'lesson-1',
  scheduledAt: '2026-12-08T15:00:00.000Z',
  status: 'SCHEDULED',
  title: 'Intro lesson',
  notes: 'Warm-up first.',
  summary: null,
  summarySentAt: null,
  lessonTeacherNumber: 24,
  durationMinutes: 45,
  format: 'in_person',
  teacherId: 'teacher-1',
  teacherName: 'Sarah Chen',
  studentId: 'student-1',
  studentName: 'Emma Stone',
  studentEmail: 'emma@strummy.app',
  studentLevel: null,
  studentColor: null,
  teacherColor: null,
  songs: [
    {
      songId: 'song-1',
      title: 'Wonderwall',
      author: 'Oasis',
      key: 'G',
      status: 'started',
      notes: 'Slow intro.',
      releaseYear: null,
    },
  ],
  ...overrides,
});

const library = [{ id: 'song-9', title: 'Blackbird', author: 'The Beatles' }];

const renderStaff = (overrides: Partial<LessonDetail> = {}, history: LessonHistoryEntry[] = []) =>
  renderServerTree(
    <LessonDetailMobile
      lesson={makeLesson(overrides)}
      canEdit
      assignments={[]}
      counterpartDisplay="Emma Stone"
      library={library}
      history={history}
    />
  );

const renderStudent = () =>
  renderServerTree(
    <LessonDetailMobile
      lesson={makeLesson()}
      canEdit={false}
      assignments={[]}
      counterpartDisplay="Sarah Chen"
      isStudentView
    />
  );

afterEach(() => {
  updateLessonSongStatusMock.mockReset();
  refreshMock.mockReset();
  jest.restoreAllMocks();
});

describe('LessonDetailMobile — staff', () => {
  it('moves a song one stage forward and back with the stage buttons', async () => {
    await renderStaff();

    fireEvent.click(screen.getByRole('button', { name: 'Next stage of Wonderwall' }));
    await waitFor(() =>
      expect(updateLessonSongStatusMock).toHaveBeenCalledWith('lesson-1', 'song-1', 'remembered')
    );
    expect(screen.getByText('Remembered')).toBeInTheDocument();

    const previous = screen.getByRole('button', { name: 'Previous stage of Wonderwall' });
    await waitFor(() => expect(previous).toBeEnabled());
    fireEvent.click(previous);
    await waitFor(() =>
      expect(updateLessonSongStatusMock).toHaveBeenLastCalledWith('lesson-1', 'song-1', 'started')
    );
  });

  it('moves a song at "slow tempo" forward, not back to the first stage', async () => {
    const song = { ...makeLesson().songs[0], status: 'slow_tempo' };
    await renderStaff({ songs: [song] });
    fireEvent.click(screen.getByRole('button', { name: 'Next stage of Wonderwall' }));
    await waitFor(() =>
      expect(updateLessonSongStatusMock).toHaveBeenCalledWith('lesson-1', 'song-1', 'remembered')
    );
  });

  it('offers no History in the ⋯ menu when the page gives none', async () => {
    await renderStaff();
    fireEvent.keyDown(screen.getByRole('button', { name: 'Lesson menu' }), { key: 'Enter' });
    expect(await screen.findAllByRole('menuitem')).toHaveLength(2);
    expect(screen.queryByRole('menuitem', { name: /History/ })).not.toBeInTheDocument();
  });

  it('offers Edit, History and Delete in the ⋯ menu', async () => {
    await renderStaff({}, [
      { id: 'h1', changeType: 'created', label: 'Created', changedAt: '2026-12-01T10:00:00Z' },
    ]);

    fireEvent.keyDown(screen.getByRole('button', { name: 'Lesson menu' }), { key: 'Enter' });

    expect(await screen.findByRole('menuitem', { name: /Edit/ })).toHaveAttribute(
      'href',
      '/dashboard/lessons/lesson-1/edit'
    );
    expect(screen.getByRole('menuitem', { name: /History/ })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: /Delete lesson/ })).toBeInTheDocument();
  });

  it('finishes a scheduled lesson through the lessons API', async () => {
    const fetchMock = jest.fn().mockResolvedValue({ ok: true });
    global.fetch = fetchMock as unknown as typeof fetch;
    await renderStaff();

    fireEvent.click(screen.getByRole('button', { name: 'Finish lesson' }));

    await waitFor(() => expect(refreshMock).toHaveBeenCalled());
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/lessons/lesson-1',
      expect.objectContaining({ method: 'PUT', body: JSON.stringify({ status: 'COMPLETED' }) })
    );
  });

  it('says so when finishing fails', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: false }) as unknown as typeof fetch;
    await renderStaff();

    fireEvent.click(screen.getByRole('button', { name: 'Finish lesson' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not finish the lesson.');
  });

  it('does not offer to finish a lesson that is already completed', async () => {
    await renderStaff({ status: 'COMPLETED' });
    expect(screen.queryByRole('button', { name: 'Finish lesson' })).not.toBeInTheDocument();
  });
});

describe('LessonDetailMobile — student', () => {
  it('shows the lesson read-only: no menu, stage buttons, finish bar or editable notes', async () => {
    await renderStudent();

    expect(screen.getByRole('heading', { name: 'Intro lesson' })).toBeInTheDocument();
    expect(screen.getByText('Slow intro.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Lesson menu' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /stage of/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Finish lesson' })).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Assign/ })).not.toBeInTheDocument();
  });

  it('does not link the counterpart card to a student profile', async () => {
    await renderStudent();
    const links = screen.getAllByRole('link').map((link) => link.getAttribute('href'));
    expect(links.some((href) => href?.startsWith('/dashboard/users/'))).toBe(false);
  });
});
