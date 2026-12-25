/**
 * Component tests: LessonNotesEditor — save-on-blur and the visible save state.
 */
import React from 'react';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderPolish } from '@/lib/testing/intl-test-utils';
import { LessonNotesEditor } from './LessonDetail.NotesEditor';

const fetchMock = jest.fn();
beforeEach(() => {
  global.fetch = fetchMock as unknown as typeof fetch;
});
afterEach(() => fetchMock.mockReset());

const type = (value: string) => {
  const box = screen.getByRole('textbox', { name: 'Notatki z lekcji' });
  fireEvent.change(box, { target: { value } });
  fireEvent.blur(box);
};

describe('LessonNotesEditor', () => {
  it('shows nothing until something is saved, then "✓ Zapisano HH:MM"', async () => {
    fetchMock.mockResolvedValue({ ok: true });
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

    fetchMock.mockResolvedValue({ ok: true });
    fireEvent.blur(screen.getByRole('textbox', { name: 'Notatki z lekcji' }));

    await waitFor(() => expect(screen.getByText(/^✓ Zapisano/)).toBeInTheDocument());
    expect(screen.queryByText('Nie udało się zapisać notatek.')).not.toBeInTheDocument();
  });
});
