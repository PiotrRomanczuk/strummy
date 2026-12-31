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

  it('gives the reason of a refusal in the student’s language', async () => {
    submit.mockResolvedValueOnce({ error: 'drill_closed', attemptsSaved: true });
    renderPolish(<ChordQuiz drill={drill} />);
    play();

    expect(await screen.findByText('To zadanie nie przyjmuje już wyników.')).toBeInTheDocument();
  });

  it('can be sent again, without storing the same answers twice', async () => {
    submit.mockResolvedValueOnce({ error: 'save_failed', attemptsSaved: true });
    renderWithIntl(<ChordQuiz drill={drill} />);
    play();

    fireEvent.click(await screen.findByRole('button', { name: 'Save again' }));
    await screen.findByText('Results saved.');

    const [first, second] = submit.mock.calls;
    expect(second).toEqual([first[0], 'a-1', { attemptsSaved: true }]);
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
