/**
 * Rounds over a fixed set of chords: the chords due for review, and a drill a
 * teacher assigned. Two things a student could not get past before:
 *  - reviewing one, two or three due chords threw ("Cannot pick 3 distractors")
 *    and the page showed the error screen instead of the round;
 *  - saving a round refreshes the page, the refreshed list of due chords drew
 *    new questions under the summary, and "Got right" / "Need work" named
 *    chords the student was never asked.
 */
import { act, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';

import { submitChordQuizSession } from '@/app/actions/chord-quiz';
import {
  answerQuestion,
  choiceName,
  chordOnScreen,
  goToNext,
  playRound,
  quizChoices,
} from '@/lib/testing/chord-quiz-screen';
import { renderWithIntl } from '@/lib/testing/intl-test-utils';
import { ChordQuiz } from './ChordQuiz';

jest.mock('@/app/actions/chord-quiz', () => ({ submitChordQuizSession: jest.fn() }));

const DUE = ['C-open', 'G-open', 'Am-open', 'Em-open', 'D-open'];
const NAMES = ['C', 'G', 'Am', 'Em', 'D'];

/** Chord names in one of the summary's strips, or [] when it is not shown. */
const strip = (title: 'Got right' | 'Need work'): string[] => {
  const card = screen.queryByRole('heading', { name: title })?.closest('div')?.parentElement;
  if (!card) return [];
  return within(card)
    .getAllByRole('listitem')
    .map((item) => item.lastElementChild?.textContent ?? '');
};
const summary = () => ({ right: strip('Got right'), wrong: strip('Need work') });

beforeEach(() => {
  jest.mocked(submitChordQuizSession).mockResolvedValue({ success: true, inserted: 1 });
});

describe('a review round', () => {
  it.each([1, 2, 3, 4])('opens with %i due chord(s) and offers four answers', (count) => {
    renderWithIntl(<ChordQuiz dueChordIds={DUE.slice(0, count)} initialMode="review" />);

    expect(screen.getByText(`Question 1 of ${count} · Name the chord`)).toBeInTheDocument();
    for (let i = 0; i < count; i++) {
      const names = quizChoices().map(choiceName);
      expect(new Set(names).size).toBe(4);
      expect(names).toContain(chordOnScreen());
      expect(NAMES.slice(0, count)).toContain(answerQuestion(true));
      goToNext();
    }
    expect(screen.getByText('Session complete')).toBeInTheDocument();
  });

  it('keeps the chords it asked when saving refreshes the page', async () => {
    const { rerender } = renderWithIntl(<ChordQuiz dueChordIds={DUE} initialMode="review" />);
    const played = playRound([true, false, true, false, true]);
    await screen.findByText('Results saved.');

    // What the refresh hands down: the round is saved, so nothing is due any more.
    rerender(<ChordQuiz dueChordIds={[]} initialMode="review" />);
    await act(async () => undefined);

    expect(summary()).toEqual(played);
  });

  it('is not redrawn by a refresh in the middle', async () => {
    const { rerender } = renderWithIntl(<ChordQuiz dueChordIds={DUE} initialMode="review" />);
    const first = answerQuestion(true);
    goToNext();
    const second = chordOnScreen();

    rerender(<ChordQuiz dueChordIds={['F-barre', 'Bm-barre']} initialMode="review" />);
    await act(async () => undefined);

    expect(chordOnScreen()).toBe(second);
    expect(screen.getByText('Question 2 of 5 · Name the chord')).toBeInTheDocument();
    const rest = playRound([true, true, true, true]).right;
    expect([first, ...rest].sort()).toEqual([...NAMES].sort());
  });

  it('draws "Play again" from the chords that are due by then', async () => {
    const { rerender } = renderWithIntl(<ChordQuiz dueChordIds={DUE} initialMode="review" />);
    playRound([true, true, true, true, true]);
    await screen.findByText('Results saved.');
    rerender(<ChordQuiz dueChordIds={['F-barre', 'Bm-barre']} initialMode="review" />);

    await act(async () => screen.getByRole('button', { name: /play again/i }).click());

    expect(screen.getByText('Question 1 of 2 · Name the chord')).toBeInTheDocument();
    expect(playRound([true, true]).right.sort()).toEqual(['Bm', 'F']);
  });
});

describe("a teacher's drill", () => {
  const CHORDS = ['C-open', 'G-open', 'Am-open', 'E-open'];
  // The page builds this object on every render, so a refresh brings a new one.
  const quiz = () => <ChordQuiz drill={{ assignmentId: 'a-1', chordIds: [...CHORDS] }} />;

  it('keeps the chords it asked when saving refreshes the page', async () => {
    const { rerender } = renderWithIntl(quiz());
    const played = playRound([false, true, true, false]);
    await screen.findByText('Results saved.');

    for (let refresh = 0; refresh < 5; refresh++) {
      rerender(quiz());
      await act(async () => undefined);
      expect(summary()).toEqual(played);
    }
  });
});
