import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';

import { renderPolish } from '@/lib/testing/intl-test-utils';
import { CourseQuestions } from './CourseQuestions';
import type { CourseQuestion } from './theory-questions.types';

const mockAnswer = jest.fn();
const mockRefresh = jest.fn();
jest.mock('@/app/dashboard/theory/question-actions', () => ({
  answerTheoryQuestion: (...a: unknown[]) => mockAnswer(...a),
}));
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), refresh: mockRefresh }),
}));

const question = (id: string, answer: string | null, name: string | null): CourseQuestion => ({
  id,
  body: `Pytanie ${id}`,
  answer,
  answeredAt: answer === null ? null : '2026-12-21T12:00:00Z',
  createdAt: '2026-12-21T10:00:00Z',
  lessonId: `l-${id}`,
  lessonTitle: `Rozdział ${id}`,
  studentName: name,
});

const setup = (questions: CourseQuestion[]) =>
  renderPolish(<CourseQuestions courseId="c-1" questions={questions} />);

beforeEach(() => jest.clearAllMocks());

describe('CourseQuestions', () => {
  it('says so when nobody has asked', () => {
    setup([]);
    expect(
      screen.getByText('Nikt jeszcze nie zadał pytania pod rozdziałem tego kursu.')
    ).toBeInTheDocument();
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
  });

  it('starts on the questions without an answer and shows all of them when the filter is off', async () => {
    setup([question('1', null, 'Anna Kowalska'), question('2', 'Tak.', null)]);
    expect(screen.getByText('1 pytanie bez odpowiedzi')).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'Tylko bez odpowiedzi' })).toBeChecked();
    expect(screen.getByText('Pytanie 1')).toBeInTheDocument();
    expect(screen.queryByText('Pytanie 2')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Rozdział 1' })).toHaveAttribute(
      'href',
      '/dashboard/theory/c-1/l-1'
    );

    await userEvent.click(screen.getByRole('switch'));
    expect(screen.getByRole('switch')).not.toBeChecked();
    expect(screen.getByText('Pytanie 2')).toBeInTheDocument();
    // a student whose profile is not readable gets a generic name
    expect(screen.getByText('Uczeń')).toBeInTheDocument();
  });

  it('shows every question when all of them are answered', () => {
    setup([question('2', 'Tak.', 'Ola')]);
    expect(screen.getByText('Każde pytanie ma odpowiedź.')).toBeInTheDocument();
    expect(screen.getByRole('switch')).not.toBeChecked();
    expect(screen.getByText('Tak.')).toBeInTheDocument();
  });

  it('answers in place and says the student will see it', async () => {
    mockAnswer.mockResolvedValue({ isFirstAnswer: true });
    setup([question('1', null, 'Anna Kowalska')]);
    await userEvent.type(screen.getByLabelText('Odpowiedź'), 'Za gryfem.');
    await userEvent.click(screen.getByRole('button', { name: 'Odpowiedz' }));
    await waitFor(() => expect(mockRefresh).toHaveBeenCalled());
    expect(mockAnswer).toHaveBeenCalledWith('c-1', '1', 'Za gryfem.');
    const item = screen.getByText('Pytanie 1').closest('li') as HTMLElement;
    expect(within(item).getByRole('status')).toHaveTextContent('Odpowiedź zapisana');
  });

  it('lets the teacher correct an answer, or cancel and keep the old one', async () => {
    mockAnswer.mockResolvedValue({ error: 'Invalid text' });
    setup([question('2', 'Tak.', 'Ola')]);
    await userEvent.click(screen.getByRole('button', { name: 'Popraw odpowiedź' }));
    const field = screen.getByLabelText('Odpowiedź');
    expect(field).toHaveValue('Tak.');
    await userEvent.type(field, ' Zawsze.');
    await userEvent.click(screen.getByRole('button', { name: 'Zapisz odpowiedź' }));
    await waitFor(() =>
      expect(screen.getByText('Odpowiedź może mieć od 1 do 4000 znaków.')).toBeInTheDocument()
    );
    await userEvent.click(screen.getByRole('button', { name: 'Anuluj' }));
    expect(screen.queryByLabelText('Odpowiedź')).not.toBeInTheDocument();
    expect(screen.getByText('Tak.')).toBeInTheDocument();
  });

  it('shows an error line when the request itself fails', async () => {
    mockAnswer.mockRejectedValue(new Error('network'));
    setup([question('1', null, 'Anna Kowalska')]);
    await userEvent.type(screen.getByLabelText('Odpowiedź'), 'Hm');
    await userEvent.click(screen.getByRole('button', { name: 'Odpowiedz' }));
    await waitFor(() => expect(screen.getByText(/Nie udało się zapisać/)).toBeInTheDocument());
  });
});
