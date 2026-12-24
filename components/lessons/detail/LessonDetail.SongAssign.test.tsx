/**
 * Component tests: homework from the lesson page — one song ("+ Zadaj") and all
 * of them ("Szybko zadaj…"). A song that was not assigned is said so by name or
 * by number; one that already is homework is not a failure.
 */
import React from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';

const assignMock = jest.fn();
const assignAllMock = jest.fn();
jest.mock('@/app/dashboard/lessons/actions', () => ({
  quickAssignSongFromLesson: (...args: unknown[]) => assignMock(...args),
  bulkAssignSongsFromLesson: (...args: unknown[]) => assignAllMock(...args),
}));
const refreshMock = jest.fn();
jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh: refreshMock }) }));
const toastErrorMock = jest.fn();
jest.mock('sonner', () => ({ toast: { error: (...args: unknown[]) => toastErrorMock(...args) } }));

import { renderPolish } from '@/lib/testing/intl-test-utils';
import { LessonQuickAssignAll } from './LessonDetail.QuickAssignAll';
import { LessonSongAssign } from './LessonDetail.SongAssign';

afterEach(() => {
  for (const mock of [assignMock, assignAllMock, refreshMock, toastErrorMock]) mock.mockReset();
});

describe('LessonSongAssign', () => {
  const button = () => screen.getByRole('button', { name: 'Zadaj jako pracę domową' });
  beforeEach(() => {
    renderPolish(<LessonSongAssign lessonId="l1" songId="s1" songTitle="Etiuda" studentId="u1" />);
  });

  it.each([
    ['was assigned', { success: true, assignmentId: 'a1' }],
    ['already is homework', { alreadyExists: true }],
  ])('confirms a song that %s', async (_case, answer) => {
    assignMock.mockResolvedValue(answer);
    fireEvent.click(button());

    expect(await screen.findByText(/Zadane jako praca domowa/)).toBeInTheDocument();
    expect(assignMock).toHaveBeenCalledWith('l1', 's1', 'Etiuda', 'u1');
    expect(toastErrorMock).not.toHaveBeenCalled();
  });

  it.each([
    ['the action refuses', () => assignMock.mockResolvedValue({ error: 'Lesson not found' })],
    ['the request fails', () => assignMock.mockRejectedValue(new Error('offline'))],
  ])('names the song that was not assigned when %s, and can be tried again', async (_c, fail) => {
    fail();
    fireEvent.click(button());

    await waitFor(() =>
      expect(toastErrorMock).toHaveBeenCalledWith(
        'Nie udało się zadać utworu „Etiuda”. Spróbuj ponownie.'
      )
    );
    expect(screen.queryByText(/Zadane jako praca domowa/)).not.toBeInTheDocument();
    await waitFor(() => expect(button()).toBeEnabled());
  });
});

describe('LessonQuickAssignAll', () => {
  const songs = [
    { id: 's1', title: 'Etiuda' },
    { id: 's2', title: 'Blackbird' },
  ];
  const click = () => {
    renderPolish(<LessonQuickAssignAll lessonId="l1" studentId="u1" songs={songs} />);
    fireEvent.click(screen.getByRole('button'));
  };

  it('refreshes the page and stays quiet when nothing failed', async () => {
    assignAllMock.mockResolvedValue({ created: 1, skipped: 1, failed: 0 });
    click();
    await waitFor(() => expect(refreshMock).toHaveBeenCalledTimes(1));
    expect(assignAllMock).toHaveBeenCalledWith('l1', songs, 'u1');
    expect(toastErrorMock).not.toHaveBeenCalled();
  });

  it.each([
    [1, 'Nie udało się zadać 1 utworu.'],
    [2, 'Nie udało się zadać 2 utworów.'],
    [5, 'Nie udało się zadać 5 utworów.'],
  ])('says how many were not assigned (%i) and still shows the others', async (failed, text) => {
    assignAllMock.mockResolvedValue({ created: 1, skipped: 0, failed });
    click();
    await waitFor(() => expect(toastErrorMock).toHaveBeenCalledWith(text));
    await waitFor(() => expect(refreshMock).toHaveBeenCalledTimes(1));
  });

  it('counts every song as not assigned when the request itself fails', async () => {
    assignAllMock.mockRejectedValue(new Error('offline'));
    click();
    await waitFor(() =>
      expect(toastErrorMock).toHaveBeenCalledWith('Nie udało się zadać 2 utworów.')
    );
  });
});
