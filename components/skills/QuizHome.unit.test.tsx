import { screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderServerTree } from '@/lib/testing/intl-test-utils';
import type { ChordQuizStats } from '@/lib/services/chord-quiz-stats-queries';

import { QuizHome } from './QuizHome';

const base: ChordQuizStats = {
  accuracy7d: 82,
  answersToday: 5,
  avgResponseMs: 3400,
  weakest: [
    { chordId: 'F-barre', pct: 45, attempts: 8 },
    { chordId: 'C-open', pct: 75, attempts: 8 },
    { chordId: 'G-open', pct: 95, attempts: 8 },
  ],
  totalXp: 1340,
  xpToday: 25,
  sessionsToday: 1,
  streak: 6,
};

const href = (name: RegExp) => screen.getByRole('link', { name }).getAttribute('href');

describe('QuizHome', () => {
  it('shows Polish-formatted tiles and the home links', async () => {
    await renderServerTree(await QuizHome({ stats: base, dueCount: 8 }));

    expect(screen.getByText(/^1\s340$/)).toBeInTheDocument();
    expect(screen.getByText(/^3,4\s+s$/)).toBeInTheDocument();
    expect(screen.getByText('25/40')).toBeInTheDocument();
    expect(screen.queryByText(/5 min/)).not.toBeInTheDocument();
    expect(href(/progress/i)).toBe('/dashboard/skills/history');
  });

  it('offers the review card, opening the quiz in review mode, when chords are due', async () => {
    await renderServerTree(await QuizHome({ stats: base, dueCount: 8 }));

    expect(screen.getByText('8 due')).toBeInTheDocument();
    expect(href(/Review due chords/i)).toBe('/dashboard/skills/chord-quiz?mode=review');
    expect(href(/Name the Chord/i)).toBe('/dashboard/skills/chord-quiz');
  });

  it('hides the review card when nothing is due', async () => {
    await renderServerTree(await QuizHome({ stats: base, dueCount: 0 }));

    expect(screen.queryByText(/Review due chords/i)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Name the Chord/i })).toBeInTheDocument();
  });

  it('first time: no attempts → first-round call to action and the empty hint', async () => {
    const empty: ChordQuizStats = {
      ...base,
      accuracy7d: null,
      avgResponseMs: null,
      weakest: [],
      totalXp: 0,
      xpToday: 0,
      sessionsToday: 0,
      streak: 0,
    };
    await renderServerTree(await QuizHome({ stats: empty, dueCount: 0 }));

    expect(screen.getByText('Play your first round')).toBeInTheDocument();
    expect(screen.getByText(/Play a round and the chords you miss most/)).toBeInTheDocument();
    expect(screen.getAllByText('—')).toHaveLength(2);
  });

  it('goal reached → the "streak safe" message replaces the XP-left line', async () => {
    await renderServerTree(await QuizHome({ stats: { ...base, xpToday: 40 }, dueCount: 0 }));

    expect(screen.getByRole('status')).toHaveTextContent('Daily goal reached — streak safe.');
  });

  it('colours weakest chords by accuracy', async () => {
    await renderServerTree(await QuizHome({ stats: base, dueCount: 0 }));

    expect(screen.getByText('45%').className).toContain('--danger');
    expect(screen.getByText('75%').className).toContain('--gold-2');
    expect(screen.getByText('95%').className).toContain('--success');
  });
});
