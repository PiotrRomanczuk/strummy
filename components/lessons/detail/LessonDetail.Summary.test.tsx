/** Summary card: Polish labels, sent state, server errors as Polish text. */
import { fireEvent, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderPolish } from '@/lib/testing/intl-test-utils';

import { LessonSummaryCard } from './LessonDetail.Summary';

const generate = jest.fn();
const save = jest.fn();
jest.mock('@/app/dashboard/lessons/lesson-summary-actions', () => ({
  generateLessonSummaryAction: (...a: unknown[]) => generate(...a),
  saveLessonSummaryAction: (...a: unknown[]) => save(...a),
  sendLessonSummaryAction: jest.fn(),
}));

const card = (summary: string | null, sentAt: string | null = null) =>
  renderPolish(<LessonSummaryCard lessonId="l1" summary={summary} sentAt={sentAt} canEdit />);

describe('LessonSummaryCard (pl)', () => {
  it('offers only generation while empty', () => {
    card(null);
    expect(screen.getByRole('button', { name: '✦ Wygeneruj z AI' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Zapisz' })).not.toBeInTheDocument();
  });

  it('shows save, send and "Jeszcze nie wysłano" for an unsent summary', () => {
    card('Marek, dobra robota.');
    expect(screen.getByRole('button', { name: '✦ Wygeneruj ponownie' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Zapisz' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Wyślij uczniowi' })).toBeInTheDocument();
    expect(screen.getByText('Jeszcze nie wysłano')).toBeInTheDocument();
  });

  it('shows the sent date in Polish and "Wyślij ponownie"', () => {
    card('Marek, dobra robota.', '2026-12-01T16:50:00.000Z');
    expect(screen.getByText('Wysłano 1 gru 2026')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Wyślij ponownie' })).toBeInTheDocument();
  });

  it('keeps the field open when the teacher empties it to write their own', () => {
    card('Szkic z AI');
    const field = screen.getByRole('textbox', { name: 'Podsumowanie lekcji' });
    fireEvent.change(field, { target: { value: '' } });
    expect(field).toBeInTheDocument();
    // An empty message can be neither saved nor sent.
    expect(screen.queryByRole('button', { name: 'Wyślij uczniowi' })).not.toBeInTheDocument();

    fireEvent.change(field, { target: { value: 'Marek, świetna zwrotka.' } });
    expect(field).toHaveValue('Marek, świetna zwrotka.');
    expect(screen.getByRole('button', { name: 'Wyślij uczniowi' })).toBeEnabled();
  });

  it('keeps the text and says so when the request does not get through', async () => {
    save.mockRejectedValue(new TypeError('Failed to fetch'));
    card('Marek, dobra robota.');
    const field = screen.getByRole('textbox', { name: 'Podsumowanie lekcji' });
    fireEvent.change(field, { target: { value: 'Marek, świetna zwrotka.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Zapisz' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(field).toHaveValue('Marek, świetna zwrotka.');
  });

  it('turns a server error into Polish text', async () => {
    generate.mockResolvedValue({
      success: false,
      error: 'The lesson has no songs or notes to summarise yet',
    });
    card(null);
    fireEvent.click(screen.getByRole('button', { name: '✦ Wygeneruj z AI' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Lekcja nie ma jeszcze utworów ani notatek'
    );
  });

  it('tells a teacher who no longer teaches the student why nothing was saved', async () => {
    generate.mockResolvedValue({ success: false, error: 'This collaboration has ended' });
    card('Marek, dobra robota.');
    fireEvent.click(screen.getByRole('button', { name: '✦ Wygeneruj ponownie' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Nie uczysz już tego ucznia');
  });

  it('never shows an unknown server message raw', async () => {
    generate.mockResolvedValue({ success: false, error: 'upstream 503 boom' });
    card(null);
    fireEvent.click(screen.getByRole('button', { name: '✦ Wygeneruj z AI' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Nie udało się wykonać operacji');
    expect(screen.queryByText(/boom/)).not.toBeInTheDocument();
  });
});
