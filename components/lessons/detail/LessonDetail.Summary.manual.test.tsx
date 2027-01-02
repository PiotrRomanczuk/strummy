/** Summary card while AI is switched off: written by hand or filled in from the lesson. */
import { fireEvent, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { sendLessonSummaryAction } from '@/app/dashboard/lessons/lesson-summary-actions';
import { renderPolish } from '@/lib/testing/intl-test-utils';

import { LessonSummaryCard } from './LessonDetail.Summary';

jest.mock('@/lib/config/features', () => ({ SHOW_AI_FEATURES: false }));

const generate = jest.fn();
jest.mock('@/app/dashboard/lessons/lesson-summary-actions', () => ({
  generateLessonSummaryAction: (...a: unknown[]) => generate(...a),
  saveLessonSummaryAction: jest.fn(),
  sendLessonSummaryAction: jest.fn(),
}));

const card = (summary: string | null) =>
  renderPolish(<LessonSummaryCard lessonId="l1" summary={summary} sentAt={null} canEdit />);

describe('LessonSummaryCard with AI off', () => {
  it('starts with an empty field the teacher can write in', () => {
    card(null);
    const field = screen.getByRole('textbox', { name: 'Podsumowanie lekcji' });
    expect(field).toHaveValue('');
    fireEvent.change(field, { target: { value: 'Ania, świetna zwrotka.' } });
    expect(screen.getByRole('button', { name: 'Zapisz' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Wyślij uczniowi' })).toBeEnabled();
  });

  it('never offers to replace a text that is there, and never mentions AI', () => {
    const { container } = card('Szkic');
    expect(screen.queryByRole('button', { name: /Uzupełnij|Wygeneruj/ })).not.toBeInTheDocument();
    expect(container).not.toHaveTextContent(/\bAI\b/);
  });

  it('fills the field from the lesson on request', async () => {
    generate.mockResolvedValue({ success: true, summary: 'Cześć Ania' });
    card(null);
    fireEvent.click(screen.getByRole('button', { name: 'Uzupełnij z lekcji' }));
    expect(await screen.findByDisplayValue('Cześć Ania')).toBeInTheDocument();
  });

  it('says which text was cleared, so a newer one from another tab is not lost', async () => {
    generate.mockResolvedValue({ success: true, summary: 'Nowy szkic' });
    card('Szkic');
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Uzupełnij z lekcji' }));
    expect(await screen.findByDisplayValue('Nowy szkic')).toBeInTheDocument();
    expect(generate).toHaveBeenLastCalledWith('l1', 'Szkic');
  });

  it('does not count a text as seen when it came with the page while the field was empty', async () => {
    generate.mockResolvedValue({ success: true, summary: 'Z drugiej karty' });
    const { rerender } = card('Szkic');
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '' } });
    rerender(<LessonSummaryCard lessonId="l1" summary="Z drugiej karty" sentAt={null} canEdit />);
    expect(screen.getByRole('textbox')).toHaveValue('');
    fireEvent.click(screen.getByRole('button', { name: 'Uzupełnij z lekcji' }));
    expect(await screen.findByDisplayValue('Z drugiej karty')).toBeInTheDocument();
    expect(generate).toHaveBeenLastCalledWith('l1', 'Szkic');

    // Now it was shown: clearing it means starting over.
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Uzupełnij z lekcji' }));
    await screen.findByDisplayValue('Z drugiej karty');
    expect(generate).toHaveBeenLastCalledWith('l1', 'Z drugiej karty');
  });

  it('stays for unsaved text when the lesson turns out not to have taken place', () => {
    const page = (isHeld: boolean) => (
      <LessonSummaryCard lessonId="l1" summary="Zapisane" sentAt={null} canEdit isHeld={isHeld} />
    );
    const { rerender } = renderPolish(page(true));
    rerender(page(false));
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();

    rerender(page(true));
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Niezapisane' } });
    rerender(page(false));
    expect(screen.getByRole('textbox')).toHaveValue('Niezapisane');
  });

  it('stays to show a failed send, though the text itself was saved', async () => {
    (sendLessonSummaryAction as jest.Mock).mockResolvedValue({ success: false, error: 'x' });
    const page = (summary: string | null, isHeld: boolean) => (
      <LessonSummaryCard lessonId="l1" summary={summary} sentAt={null} canEdit isHeld={isHeld} />
    );
    const { rerender } = renderPolish(page(null, true));
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Tekst' } });
    rerender(page(null, false));
    fireEvent.click(screen.getByRole('button', { name: /Wyślij/ }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();

    rerender(page('Tekst', false));
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });
});
