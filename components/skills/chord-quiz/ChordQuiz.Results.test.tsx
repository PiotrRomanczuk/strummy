import React from 'react';
import { screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderWithIntl } from '@/lib/testing/intl-test-utils';
import { CHORD_VOICINGS } from '@/lib/music-theory/chord-voicings';
import { ChordQuizResults } from './ChordQuiz.Results';

const questions = CHORD_VOICINGS.slice(0, 10).map((voicing) => ({
  voicing,
  options: [voicing.name, 'X', 'Y', 'Z'],
}));

const render = (score: number, total: number, isOutOfHearts = false) =>
  renderWithIntl(
    <ChordQuizResults
      questions={questions.slice(0, total)}
      attempts={questions.slice(0, total).map((q, i) => ({
        chord_id: q.voicing.id,
        selected_answer: q.voicing.name,
        is_correct: i < score,
        response_time_ms: 1500,
      }))}
      score={score}
      submitState="saved"
      submitError={null}
      onRestart={jest.fn()}
      onRetry={jest.fn()}
      onContinue={jest.fn()}
      continueHref="/dashboard/skills"
      streakBefore={2}
      isFirstToday={false}
      isOutOfHearts={isOutOfHearts}
    />
  );

describe('ChordQuizResults verdicts', () => {
  it.each([
    [10, 10, 'Perfect round.'],
    [8, 10, 'Strong recall.'],
    [5, 10, 'Solid — drill the missed ones.'],
    [0, 10, 'Keep at it. Repetition is the trick.'],
  ])('%i of %i shows "%s"', (score, total, verdict) => {
    render(score, total);
    expect(screen.getByText(verdict)).toBeInTheDocument();
  });

  it('shows the out-of-hearts verdict and the saved note', () => {
    render(4, 5, true);
    expect(screen.getByText('Out of hearts — the round ends here.')).toBeInTheDocument();
    expect(screen.getByText('Results saved.')).toBeInTheDocument();
  });
});
