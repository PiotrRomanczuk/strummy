import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';

import { renderPolish } from '@/lib/testing/intl-test-utils';
import { ChapterQuestions } from './ChapterQuestions';
import type { ChapterQuestion } from './theory-questions.types';

const mockAsk = jest.fn();
const mockRefresh = jest.fn();
jest.mock('@/app/dashboard/theory/question-actions', () => ({
  askTheoryQuestion: (...a: unknown[]) => mockAsk(...a),
}));
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), refresh: mockRefresh }),
}));

const question = (id: string, answer: string | null): ChapterQuestion => ({
  id,
  body: `Pytanie ${id}`,
  answer,
  answeredAt: answer === null ? null : '2026-12-21T12:00:00Z',
  createdAt: '2026-12-21T10:00:00Z',
});

const setup = (questions: ChapterQuestion[] = []) =>
  renderPolish(<ChapterQuestions courseId="c-1" lessonId="l-1" questions={questions} />);

beforeEach(() => jest.clearAllMocks());

describe('ChapterQuestions', () => {
  it('shows the thread: an answered question with the answer, an open one as waiting', () => {
    setup([question('1', 'Za gryfem.'), question('2', null)]);
    expect(screen.getByText('Pytanie do tego rozdziału')).toBeInTheDocument();
    expect(screen.getByText('Pytanie 1')).toBeInTheDocument();
    expect(screen.getByText('Odpowiedź nauczyciela')).toBeInTheDocument();
    expect(screen.getByText('Za gryfem.')).toBeInTheDocument();
    expect(screen.getAllByText('Czeka na odpowiedź')).toHaveLength(1);
  });

  it('keeps "send" off until something is typed', async () => {
    setup();
    const send = screen.getByRole('button', { name: 'Wyślij pytanie' });
    expect(send).toBeDisabled();
    await userEvent.type(screen.getByLabelText('Twoje pytanie'), '   ');
    expect(send).toBeDisabled();
    expect(mockAsk).not.toHaveBeenCalled();
  });

  it('sends the question, empties the field, says so and refreshes the thread', async () => {
    mockAsk.mockResolvedValue({ questionId: 'q-9' });
    setup();
    const field = screen.getByLabelText('Twoje pytanie');
    await userEvent.type(field, 'Jak trzymać kostkę?');
    await userEvent.click(screen.getByRole('button', { name: 'Wyślij pytanie' }));
    await waitFor(() => expect(mockRefresh).toHaveBeenCalled());
    expect(mockAsk).toHaveBeenCalledWith('c-1', 'l-1', 'Jak trzymać kostkę?');
    expect(field).toHaveValue('');
    expect(screen.getByRole('status')).toHaveTextContent('Pytanie wysłane');
  });

  it('keeps the text and names the reason when the limit is reached', async () => {
    mockAsk.mockResolvedValue({ error: 'Too many questions waiting for an answer' });
    setup();
    const field = screen.getByLabelText('Twoje pytanie');
    await userEvent.type(field, 'Jeszcze jedno');
    await userEvent.click(screen.getByRole('button', { name: 'Wyślij pytanie' }));
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('Masz już 5 pytań bez odpowiedzi')
    );
    expect(field).toHaveValue('Jeszcze jedno');
    expect(mockRefresh).not.toHaveBeenCalled();
  });

  it('shows an error line when the request itself fails', async () => {
    mockAsk.mockRejectedValue(new Error('network'));
    setup();
    await userEvent.type(screen.getByLabelText('Twoje pytanie'), 'Halo');
    await userEvent.click(screen.getByRole('button', { name: 'Wyślij pytanie' }));
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('Nie udało się zapisać')
    );
  });
});
