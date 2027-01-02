/**
 * Component tests: LessonNotesEditor — save-on-blur and the visible save state.
 */
import React from 'react';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { toast } from 'sonner';

import { renderPolish } from '@/lib/testing/intl-test-utils';
import { LessonNotesEditor } from './LessonDetail.NotesEditor';

jest.mock('sonner', () => ({ toast: { warning: jest.fn() } }));

const fetchMock = jest.fn();
beforeEach(() => {
  global.fetch = fetchMock as unknown as typeof fetch;
});
afterEach(() => {
  fetchMock.mockReset();
  jest.mocked(toast.warning).mockClear();
});

const type = (value: string) => {
  const box = screen.getByRole('textbox', { name: 'Notatki z lekcji' });
  fireEvent.change(box, { target: { value } });
  fireEvent.blur(box);
};

describe('LessonNotesEditor', () => {
  it('shows nothing until something is saved, then "✓ Zapisano HH:MM"', async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({}) });
    renderPolish(<LessonNotesEditor lessonId="lesson-1" initial="" />);
    expect(screen.queryByText(/Zapisano/)).not.toBeInTheDocument();

    type('Pająk 4 min');

    expect(await screen.findByText(/^✓ Zapisano \d{2}:\d{2}$/)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/lessons/lesson-1',
      expect.objectContaining({ method: 'PUT', body: JSON.stringify({ notes: 'Pająk 4 min' }) })
    );
  });

  it('does not call the API when the text did not change', () => {
    renderPolish(<LessonNotesEditor lessonId="lesson-1" initial="Bez zmian" />);
    fireEvent.blur(screen.getByRole('textbox', { name: 'Notatki z lekcji' }));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('shows the failure text when the API answers with an error', async () => {
    fetchMock.mockResolvedValue({ ok: false });
    renderPolish(<LessonNotesEditor lessonId="lesson-1" initial="" />);

    type('Nowa notatka');

    expect(await screen.findByText('Nie udało się zapisać notatek.')).toBeInTheDocument();
    expect(screen.queryByText(/Zapisano/)).not.toBeInTheDocument();
  });

  it('shows the failure text when the request itself fails, and recovers on retry', async () => {
    fetchMock.mockRejectedValueOnce(new Error('offline'));
    renderPolish(<LessonNotesEditor lessonId="lesson-1" initial="" />);
    type('Nowa notatka');
    await screen.findByText('Nie udało się zapisać notatek.');

    fetchMock.mockResolvedValue({ ok: true, json: async () => ({}) });
    fireEvent.blur(screen.getByRole('textbox', { name: 'Notatki z lekcji' }));

    await waitFor(() => expect(screen.getByText(/^✓ Zapisano/)).toBeInTheDocument());
    expect(screen.queryByText('Nie udało się zapisać notatek.')).not.toBeInTheDocument();
  });

  it('offers a button that sends the same text again after a failure', async () => {
    fetchMock.mockResolvedValueOnce({ ok: false });
    renderPolish(<LessonNotesEditor lessonId="lesson-1" initial="" />);
    type('Nowa notatka');
    const retry = await screen.findByRole('button', { name: 'Spróbuj ponownie' });

    fetchMock.mockResolvedValue({ ok: true, json: async () => ({}) });
    fireEvent.click(retry);

    await waitFor(() => expect(screen.getByText(/^✓ Zapisano/)).toBeInTheDocument());
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1][1].body).toBe(JSON.stringify({ notes: 'Nowa notatka' }));
    expect(screen.queryByRole('button', { name: 'Spróbuj ponownie' })).not.toBeInTheDocument();
  });

  it('warns once, not after every save, when the calendar did not follow', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ warnings: ['calendar_not_updated'] }),
    });
    renderPolish(<LessonNotesEditor lessonId="lesson-1" initial="" />);

    type('Pierwsza');
    await waitFor(() => expect(toast.warning).toHaveBeenCalledTimes(1));
    type('Druga');
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    await screen.findByText(/^✓ Zapisano/);

    expect(toast.warning).toHaveBeenCalledTimes(1);
    expect(toast.warning).toHaveBeenCalledWith(
      'Lekcja została zapisana, ale Kalendarz Google nie został zaktualizowany.',
      expect.anything()
    );
  });
});
