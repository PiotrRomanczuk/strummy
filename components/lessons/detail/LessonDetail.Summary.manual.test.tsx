/** Summary card while AI is switched off: written by hand or filled in from the lesson. */
import { fireEvent, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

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
});
