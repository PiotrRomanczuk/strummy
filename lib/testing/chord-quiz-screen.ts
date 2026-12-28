/**
 * Reads and plays the chord quiz screen in component tests. The question and the
 * order of its answers are random, so a test finds the right answer the way the
 * quiz knows it: the name on the diagram (`data-chord-name`), which the screen
 * does not show.
 */
import { fireEvent, screen } from '@testing-library/react';

export const chordOnScreen = (): string =>
  screen.getByRole('img').closest<HTMLElement>('[data-chord-name]')?.dataset.chordName ?? '';

export const quizChoices = (): HTMLElement[] => screen.queryAllByTestId('quiz-choice');

/** The chord a choice names; the button also holds its "1"-"4" key, hidden from readers. */
export const choiceName = (choice: HTMLElement): string =>
  choice.querySelector('span:not([aria-hidden])')?.textContent ?? '';

/** Picks the right or a wrong answer and returns the chord that was asked. */
export function answerQuestion(isRight: boolean): string {
  const asked = chordOnScreen();
  const choice = quizChoices().find((c) => (choiceName(c) === asked) === isRight);
  if (!choice) throw new Error(`no ${isRight ? 'right' : 'wrong'} answer on screen for "${asked}"`);
  fireEvent.click(choice);
  return asked;
}

export const goToNext = (): void => {
  fireEvent.click(screen.getByRole('button', { name: /next question|see results/i }));
};

/** Plays a whole round; returns the chords answered right and wrong, in order. */
export function playRound(answers: boolean[]): { right: string[]; wrong: string[] } {
  const played = { right: [] as string[], wrong: [] as string[] };
  for (const isRight of answers) {
    played[isRight ? 'right' : 'wrong'].push(answerQuestion(isRight));
    goToNext();
  }
  return played;
}
