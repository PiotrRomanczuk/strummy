/**
 * Component tests: the phone and the desktop layout of a lesson are both
 * mounted, each with its own copy of the notes and of the message to the
 * student. After rotating the device the other copy must show what was saved,
 * or the next edit would write the old text over it, and "Send" would mail it.
 */
import React from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';

const updateLessonSongNotesMock = jest.fn();
jest.mock('@/app/dashboard/lessons/actions', () => ({
  updateLessonSongNotes: (...args: unknown[]) => updateLessonSongNotesMock(...args),
}));
const sendMock = jest.fn();
jest.mock('@/app/dashboard/lessons/lesson-summary-actions', () => ({
  generateLessonSummaryAction: jest.fn(),
  saveLessonSummaryAction: jest.fn(),
  sendLessonSummaryAction: (...args: unknown[]) => sendMock(...args),
}));
const refreshMock = jest.fn();
jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh: refreshMock }) }));

import { renderPolish } from '@/lib/testing/intl-test-utils';
import { MobileSongNote } from './LessonDetail.MobileSongNote';
import { LessonNotesEditor } from './LessonDetail.NotesEditor';
import { LessonSongNotes } from './LessonDetail.SongNotes';
import { LessonSummaryCard } from './LessonDetail.Summary';

const leave = (field: HTMLElement, text: string) => {
  fireEvent.change(field, { target: { value: text } });
  fireEvent.blur(field);
};

describe('the lesson notes in both layouts', () => {
  const fetchMock = jest.fn();
  const saved = () => fetchMock.mock.calls.map(([, init]) => JSON.parse(init.body).notes);
  const page = (notes: string) => (
    <>
      <LessonNotesEditor lessonId="lesson-1" initial={notes} />
      <LessonNotesEditor lessonId="lesson-1" initial={notes} />
    </>
  );
  beforeEach(() => {
    fetchMock.mockReset().mockResolvedValue({ ok: true, json: async () => ({}) });
    refreshMock.mockReset();
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  it('are fetched again after a save, so an edit in the other layout continues the new text', async () => {
    const { rerender } = renderPolish(page('stare'));
    const [phone, desktop] = screen.getAllByRole('textbox', { name: 'Notatki z lekcji' });
    leave(phone, 'nowe');
    await waitFor(() => expect(refreshMock).toHaveBeenCalledTimes(1));

    rerender(page('nowe'));
    expect(desktop).toHaveValue('nowe');
    // The copy that saved keeps its field and its "saved" line.
    expect(phone).toBeInTheDocument();
    expect(screen.getByText(/^✓ Zapisano/)).toBeInTheDocument();

    leave(desktop, `${(desktop as HTMLTextAreaElement).value} + dopisek`);
    await waitFor(() => expect(saved()).toEqual(['nowe', 'nowe + dopisek']));
  });

  it('are not fetched again when the save failed', async () => {
    fetchMock.mockResolvedValue({ ok: false });
    renderPolish(page('stare'));
    leave(screen.getAllByRole('textbox', { name: 'Notatki z lekcji' })[0], 'nowe');
    expect(await screen.findByText('Nie udało się zapisać notatek.')).toBeInTheDocument();
    expect(refreshMock).not.toHaveBeenCalled();
  });
});

describe('the note on a song in both layouts', () => {
  const page = (note: string | null) => (
    <>
      <MobileSongNote lessonId="lesson-1" songId="song-1" initialNote={note} canEdit />
      <LessonSongNotes
        lessonId="lesson-1"
        songId="song-1"
        initialNote={note}
        history={[]}
        canEdit
      />
    </>
  );

  it.each([
    ['phone', 0],
    ['desktop', 1],
  ])('saved on the %s, it shows in the other one', async (_layout, from) => {
    updateLessonSongNotesMock.mockReset().mockResolvedValue({ success: true });
    const { rerender } = renderPolish(page('stara'));
    fireEvent.click(screen.getByRole('button', { name: 'Pokaż notatkę' }));
    const fields = screen.getAllByRole('textbox', { name: 'Notatka do utworu w tej lekcji…' });
    leave(fields[from], 'nowa');
    await waitFor(() =>
      expect(updateLessonSongNotesMock).toHaveBeenCalledWith('lesson-1', 'song-1', 'nowa')
    );

    rerender(page('nowa'));
    expect(fields[1 - from]).toHaveValue('nowa');
    fireEvent.blur(fields[1 - from]);
    expect(updateLessonSongNotesMock).toHaveBeenCalledTimes(1);
  });
});

describe('the message to the student in both layouts', () => {
  const SENT_AT = '2026-12-06T10:00:00Z';
  const page = (summary: string | null, sentAt: string | null = null) => (
    <>
      <LessonSummaryCard lessonId="lesson-1" summary={summary} sentAt={sentAt} canEdit />
      <LessonSummaryCard lessonId="lesson-1" summary={summary} sentAt={sentAt} canEdit />
    </>
  );
  const fields = () => screen.getAllByRole('textbox', { name: 'Podsumowanie lekcji' });
  beforeEach(() => sendMock.mockReset());

  it('changed and sent in one, the other shows and would send the new text', async () => {
    sendMock.mockResolvedValue({ success: true, summary: 'nowa', sent: true });
    const { rerender } = renderPolish(page('stara'));
    fireEvent.change(fields()[0], { target: { value: 'nowa' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Wyślij uczniowi' })[0]);
    await waitFor(() => expect(sendMock).toHaveBeenCalledWith('lesson-1', 'nowa'));

    rerender(page('nowa', SENT_AT));
    await waitFor(() => expect(fields()[1]).toBeEnabled());
    expect(fields()[1]).toHaveValue('nowa');
    fireEvent.click(screen.getAllByRole('button', { name: 'Wyślij ponownie' })[1]);
    await waitFor(() => expect(sendMock).toHaveBeenLastCalledWith('lesson-1', 'nowa'));
  });

  it('written in one, it appears in the other, which was still empty', () => {
    const { rerender } = renderPolish(page(null));
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    rerender(page('nowa'));
    expect(fields().map((field) => (field as HTMLTextAreaElement).value)).toEqual(['nowa', 'nowa']);
  });

  it('something typed and not saved stays when the page brings another text', () => {
    const { rerender } = renderPolish(page('stara'));
    fireEvent.change(fields()[1], { target: { value: 'stara, dopisek' } });
    rerender(page('nowa'));
    expect(fields()[0]).toHaveValue('nowa');
    expect(fields()[1]).toHaveValue('stara, dopisek');
  });
});
