import { fireEvent, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';

import { submitChordQuizSession } from '@/app/actions/chord-quiz';
import { renderPolish, renderWithIntl } from '@/lib/testing/intl-test-utils';
import { ChordQuiz } from './ChordQuiz';

jest.mock('@/app/actions/chord-quiz', () => ({ submitChordQuizSession: jest.fn() }));

const submit = jest.mocked(submitChordQuizSession);
const drill = { assignmentId: 'a-1', chordIds: ['C-open', 'G-open'] };
const play = () => {
  for (let i = 0; i < drill.chordIds.length; i++) {
    fireEvent.click(screen.getAllByTestId('quiz-choice')[0]);
    fireEvent.click(screen.getAllByRole('button').at(-1)!); // "Next" / "See results"
  }
};

describe('saving a round', () => {
  beforeEach(() => submit.mockReset().mockResolvedValue({ success: true, inserted: 2 }));

  // The text of a thrown error is never for the student: a production browser gets
  // React's own English note instead of the server's words, or the network's.
  it.each([
    [
      'the save throws on the server',
      new Error(
        'Minified React error #441; visit https://react.dev/errors/441 for the full message'
      ),
    ],
    ['the connection is lost', new TypeError('Failed to fetch')],
    ['something that is not an error is thrown', 'offline'],
  ])('says in the student’s language that it failed when %s', async (_name, thrown) => {
    submit.mockRejectedValueOnce(thrown);
    renderPolish(<ChordQuiz drill={drill} />);
    play();

    expect(await screen.findByText('Nie udało się zapisać wyników.')).toHaveAttribute(
      'role',
      'status'
    );
    expect(submit).toHaveBeenCalledTimes(1);
  });

  // Another try would be refused again, and there is nothing to lose by leaving.
  it.each([
    ['drill_closed', 'To zadanie nie przyjmuje już wyników.'],
    ['drill_not_yours', 'To nie Twoje zadanie, więc wynik nie został na nim zapisany.'],
    ['drill_missing', 'Tego zadania już nie ma.'],
    ['demo_account', 'To konto demo, więc wyniki nie są zapisywane.'],
  ] as const)('%s: says why, without "Save again" or a question', async (error, reason) => {
    submit.mockResolvedValueOnce({ error });
    renderPolish(<ChordQuiz drill={drill} />);
    play();

    expect(await screen.findByText(reason)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Zapisz ponownie' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: 'Wyjdź z quizu' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('a session that ended can be saved after signing in again', async () => {
    submit.mockResolvedValueOnce({ error: 'signed_out' });
    renderWithIntl(<ChordQuiz drill={drill} />);
    play();
    await screen.findByText(/Your session has ended/);
    fireEvent.click(screen.getByRole('button', { name: 'Save again' }));
    expect(await screen.findByText('Results saved.')).toBeInTheDocument();
  });

  it('every try sends the same answers under the same ids, so they are stored once', async () => {
    submit
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce({ error: 'signed_out' });
    renderWithIntl(<ChordQuiz drill={drill} />);
    play();

    fireEvent.click(await screen.findByRole('button', { name: 'Save again' }));
    await screen.findByText(/Your session has ended/);
    fireEvent.click(screen.getByRole('button', { name: 'Save again' }));
    await screen.findByText('Results saved.');

    const [first, second, third] = submit.mock.calls;
    expect(second).toEqual(first);
    expect(third).toEqual(first);
    const ids = (first[0] as Array<{ id: string }>).map((attempt) => attempt.id);
    expect(new Set(ids).size).toBe(drill.chordIds.length);
  });

  it('asks before "Play again" throws away an unsaved result', async () => {
    submit.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    renderWithIntl(<ChordQuiz drill={drill} />);
    play();
    await screen.findByText('Could not save results.');

    fireEvent.click(screen.getByRole('button', { name: /play again/i }));
    expect(screen.getByRole('alertdialog')).toHaveTextContent('not saved yet');
    fireEvent.click(screen.getByRole('button', { name: 'Stay' }));
    expect(screen.getByRole('button', { name: 'Save again' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /play again/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Leave without saving' }));
    expect(screen.queryByText('Could not save results.')).not.toBeInTheDocument();
  });

  it('asks before the close button throws away answers of a running round', () => {
    renderWithIntl(<ChordQuiz drill={drill} />);
    const close = () => fireEvent.click(screen.getByRole('link', { name: 'Leave quiz' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();

    fireEvent.click(screen.getAllByTestId('quiz-choice')[0]);
    close();
    expect(screen.getByRole('alertdialog')).toHaveTextContent('will not be saved');
  });

  it('happens once a round, and again after "Play again"', async () => {
    renderWithIntl(<ChordQuiz drill={drill} />);
    play();
    await screen.findByText('Results saved.');
    expect(submit).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /play again/i }));
    expect(screen.queryByText('Results saved.')).not.toBeInTheDocument();
    play();
    await waitFor(() => expect(submit).toHaveBeenCalledTimes(2));
    expect(submit.mock.calls.map(([attempts]) => (attempts as unknown[]).length)).toEqual([2, 2]);
  });

  it('does not happen for a drill whose chords are all gone from the library', () => {
    renderWithIntl(<ChordQuiz drill={{ assignmentId: 'a-1', chordIds: ['Removed-shape'] }} />);
    expect(screen.getByRole('status')).toHaveTextContent(/no playable chords/i);
    expect(screen.queryByTestId('quiz-choice')).not.toBeInTheDocument();
    expect(submit).not.toHaveBeenCalled();
  });
});
