import React from 'react';
import { fireEvent, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { __setMockLocale } from '@/lib/testing/__mocks__/next-intl-server';
import { renderPolish, renderServerTree } from '@/lib/testing/intl-test-utils';

import { QuizHistoryHeatmap } from './QuizHistory.Heatmap';
import { QuizHistoryMastery } from './QuizHistory.Mastery';

const chords = Array.from({ length: 14 }, (_, i) => ({
  chordId: `c${i}`,
  name: `Ch${i}`,
  pct: i * 7,
  attempts: 4,
}));

describe('QuizHistoryMastery', () => {
  it('shows the 12 weakest first and switches to the 12 best without reload', () => {
    renderPolish(<QuizHistoryMastery chords={chords} quizHref="/q" />);
    expect(screen.getByRole('button', { name: 'Do poprawy' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(screen.getByText('Ch0')).toBeInTheDocument();
    expect(screen.queryByText('Ch13')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Najlepsze' }));
    expect(screen.getByText('Ch13')).toBeInTheDocument();
    expect(screen.queryByText('Ch0')).not.toBeInTheDocument();
  });

  it('renders the empty state with a play button', () => {
    renderPolish(<QuizHistoryMastery chords={[]} quizHref="/dashboard/skills/chord-quiz" />);
    expect(screen.getByText('Zagraj rundę, aby zacząć historię.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Zagraj' })).toHaveAttribute(
      'href',
      '/dashboard/skills/chord-quiz'
    );
  });
});

describe('QuizHistoryHeatmap', () => {
  afterEach(() => __setMockLocale('en'));

  it('labels each cell with a Polish date and answer count', async () => {
    __setMockLocale('pl');
    const now = new Date(2026, 11, 9, 12, 0);
    const weeks = Array.from({ length: 12 }, () => Array<number>(7).fill(0));
    weeks[11][1] = 12;
    weeks[11][0] = 1;
    await renderServerTree(await QuizHistoryHeatmap({ weeks, now }));
    expect(screen.getByRole('img', { name: '8 grudnia · 12 odpowiedzi' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: '7 grudnia · 1 odpowiedź' })).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: /10 grudnia/ })).not.toBeInTheDocument();
  });
});
