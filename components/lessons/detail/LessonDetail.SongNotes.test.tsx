/**
 * Component tests: the note (and history, when given) under a song — the teacher's note, saved
 * on blur, and what earlier lessons said; and what of it a student gets.
 */
import React from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';

const updateLessonSongNotesMock = jest.fn();
jest.mock('@/app/dashboard/lessons/actions', () => ({
  updateLessonSongNotes: (...args: unknown[]) => updateLessonSongNotesMock(...args),
}));

import { renderPolish } from '@/lib/testing/intl-test-utils';
import { LessonSongNotes } from './LessonDetail.SongNotes';

const FAILURE_TEXT = 'Nie udało się zapisać notatek.';
const history = [
  { date: '2026-11-24T16:00:00Z', status: 'remembered', notes: 'Zwrotka bez kartki' },
  { date: '2026-11-17T16:00:00Z', status: 'slow_tempo', notes: null },
  { date: '2026-11-10T16:00:00Z', status: null, notes: null },
];

const renderNotes = (props: Partial<React.ComponentProps<typeof LessonSongNotes>> = {}) =>
  renderPolish(
    <LessonSongNotes
      lessonId="lesson-1"
      songId="song-1"
      initialNote={null}
      history={[]}
      canEdit
      {...props}
    />
  );
const field = () => screen.getByRole('textbox', { name: 'Notatka do utworu w tej lekcji…' });
const write = (text: string) => {
  fireEvent.change(field(), { target: { value: text } });
  fireEvent.blur(field());
};

afterEach(() => updateLessonSongNotesMock.mockReset());

describe('LessonSongNotes — teacher', () => {
  it('saves a new note when the field is left, once', async () => {
    updateLessonSongNotesMock.mockResolvedValue({ success: true });
    renderNotes();
    fireEvent.click(screen.getByRole('button', { name: 'Dodaj notatkę' }));
    write('Bicie w refrenie');

    await waitFor(() =>
      expect(updateLessonSongNotesMock).toHaveBeenCalledWith(
        'lesson-1',
        'song-1',
        'Bicie w refrenie'
      )
    );
    await waitFor(() => expect(field()).not.toHaveClass('opacity-60'));
    fireEvent.blur(field());
    expect(updateLessonSongNotesMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['the action refuses', () => updateLessonSongNotesMock.mockResolvedValueOnce({ error: 'x' })],
    ['the request fails', () => updateLessonSongNotesMock.mockRejectedValueOnce(new Error('x'))],
  ])('keeps the text and says so when %s, and saves it on the next try', async (_case, fail) => {
    fail();
    renderNotes({ initialNote: 'Stara' });
    fireEvent.click(screen.getByRole('button', { name: 'Pokaż notatkę' }));
    write('Nowa');
    expect(await screen.findByText(FAILURE_TEXT)).toBeInTheDocument();
    expect(field()).toHaveValue('Nowa');

    updateLessonSongNotesMock.mockResolvedValue({ success: true });
    fireEvent.blur(field());
    await waitFor(() => expect(updateLessonSongNotesMock).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByText(FAILURE_TEXT)).not.toBeInTheDocument());
  });

  it('sends the note again from the Try again button', async () => {
    updateLessonSongNotesMock.mockResolvedValueOnce({ error: 'x' });
    renderNotes({ initialNote: 'Stara' });
    fireEvent.click(screen.getByRole('button', { name: 'Pokaż notatkę' }));
    write('Nowa');
    const retry = await screen.findByRole('button', { name: 'Spróbuj ponownie' });

    updateLessonSongNotesMock.mockResolvedValue({ success: true });
    fireEvent.click(retry);

    await waitFor(() => expect(screen.queryByText(FAILURE_TEXT)).not.toBeInTheDocument());
    expect(updateLessonSongNotesMock).toHaveBeenCalledTimes(2);
    expect(updateLessonSongNotesMock).toHaveBeenLastCalledWith('lesson-1', 'song-1', 'Nowa');
  });

  it('speaks of the note alone when there is no history to show', () => {
    renderNotes({ initialNote: 'Stara' });
    fireEvent.click(screen.getByRole('button', { name: 'Pokaż notatkę' }));
    expect(screen.getByRole('button', { name: 'Ukryj notatkę' })).toBeInTheDocument();
    expect(screen.queryByText(/histori/i)).not.toBeInTheDocument();
  });

  it('lists what earlier lessons said, with stage names instead of codes', () => {
    renderNotes({ history });
    fireEvent.click(screen.getByRole('button', { name: 'Notatki i historia' }));
    expect(screen.getByText('Zapamiętany · Zwrotka bez kartki')).toBeInTheDocument();
    expect(screen.getByText('Rozpoczęty')).toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();
    expect(screen.queryByText(/slow_tempo/)).not.toBeInTheDocument();
    expect(screen.getByText('24 lis')).toBeInTheDocument();
  });
});

describe('LessonSongNotes — student', () => {
  it('has nothing to press when there is no note and no history', () => {
    renderNotes({ canEdit: false });
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('reads the note but cannot change it', () => {
    renderNotes({ canEdit: false, initialNote: 'Bicie w refrenie' });
    fireEvent.click(screen.getByRole('button', { name: 'Pokaż notatkę' }));
    expect(field()).toHaveValue('Bicie w refrenie');
    expect(field()).toHaveAttribute('readonly');
    fireEvent.blur(field());
    expect(updateLessonSongNotesMock).not.toHaveBeenCalled();
  });

  it('reads the history without an empty field above it', () => {
    renderNotes({ canEdit: false, history });
    fireEvent.click(screen.getByRole('button', { name: 'Notatki i historia' }));
    expect(screen.getByText('Zapamiętany · Zwrotka bez kartki')).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });
});
