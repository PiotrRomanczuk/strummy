import { fireEvent, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';

import { submitChordQuizSession } from '@/app/actions/chord-quiz';
import { CHORD_VOICINGS } from '@/lib/music-theory/chord-voicings';
import { renderWithIntl } from '@/lib/testing/intl-test-utils';
import { ChordQuiz } from './ChordQuiz';

jest.mock('@/app/actions/chord-quiz', () => ({ submitChordQuizSession: jest.fn() }));

const submit = jest.mocked(submitChordQuizSession);

describe("a teacher's drill", () => {
  beforeEach(() => submit.mockResolvedValue({ success: true, inserted: 1 }));

  // A teacher may pick up to 30 chords. A longer drill used to ask 10 of them at
  // random, and the assignment then showed "10/10".
  it.each([1, 10, 11, 14, 30])('of %i chords asks every one of them once', async (count) => {
    const chordIds = CHORD_VOICINGS.slice(0, count).map((voicing) => voicing.id);
    renderWithIntl(<ChordQuiz drill={{ assignmentId: 'a-1', chordIds }} />);

    for (let i = 1; i <= count; i++) {
      expect(screen.getByText(`Question ${i} of ${count} · Name the chord`)).toBeInTheDocument();
      fireEvent.click(screen.getAllByTestId('quiz-choice')[0]);
      fireEvent.click(screen.getByRole('button', { name: /next question|see results/i }));
    }

    await waitFor(() => expect(submit).toHaveBeenCalledTimes(1));
    const [attempts, assignmentId] = submit.mock.calls[0] as [{ chord_id: string }[], string];
    expect(assignmentId).toBe('a-1');
    expect(attempts.map((attempt) => attempt.chord_id).sort()).toEqual([...chordIds].sort());
    await screen.findByText('Results saved.');
  });
});
