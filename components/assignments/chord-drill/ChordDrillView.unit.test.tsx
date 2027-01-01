import { screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { __setMockLocale } from '@/lib/testing/__mocks__/next-intl-server';
import { renderServerTree } from '@/lib/testing/intl-test-utils';
import { CHORD_VOICINGS } from '@/lib/music-theory/chord-voicings';
import { ChordDrillView } from './ChordDrillView';

const chords = (count: number) => CHORD_VOICINGS.slice(0, count).map((voicing) => voicing.id);
const RESULT = { score: 9, total: 14, completed_at: '2026-12-24T18:00:00Z' };

const show = (props: Partial<Parameters<typeof ChordDrillView>[0]> = {}) =>
  renderServerTree(
    <ChordDrillView
      assignmentId="a-1"
      drill={{ chord_ids: chords(3) }}
      result={null}
      canAct
      status="in_progress"
      {...props}
    />
  );
const startLink = () => screen.queryByRole('link', { name: /chord drill|ćwiczenie chwytów/i });

describe('ChordDrillView', () => {
  afterEach(() => __setMockLocale('en'));

  it.each([
    ['en', 1, 'Chord drill · 1 chord'],
    ['en', 2, 'Chord drill · 2 chords'],
    ['pl', 1, 'Ćwiczenie chwytów · 1 akord'],
    ['pl', 2, 'Ćwiczenie chwytów · 2 akordy'],
    ['pl', 4, 'Ćwiczenie chwytów · 4 akordy'],
    ['pl', 5, 'Ćwiczenie chwytów · 5 akordów'],
    ['pl', 12, 'Ćwiczenie chwytów · 12 akordów'],
    ['pl', 22, 'Ćwiczenie chwytów · 22 akordy'],
    ['pl', 30, 'Ćwiczenie chwytów · 30 akordów'],
  ] as const)('%s, %i chords: "%s"', async (locale, count, heading) => {
    __setMockLocale(locale);
    await show({ drill: { chord_ids: chords(count) } });
    expect(screen.getByText(heading)).toBeInTheDocument();
  });

  it('names the chords, and shows an id the library no longer has as it is stored', async () => {
    await show({ drill: { chord_ids: ['Fsharpm-barre', 'Removed-shape'] } });
    expect(screen.getByText('F#m')).toBeInTheDocument();
    expect(screen.getByText('Removed-shape')).toBeInTheDocument();
  });

  it('lets the student start, and tells anyone else the result is awaited', async () => {
    const { unmount } = await show();
    expect(startLink()).toHaveAttribute('href', '/dashboard/skills/chord-quiz?drill=a-1');
    unmount();

    await show({ canAct: false });
    expect(startLink()).not.toBeInTheDocument();
    expect(screen.getByText('Awaiting the student’s result.')).toBeInTheDocument();
  });

  // The database refuses the result of a cancelled assignment, so a student could
  // play the whole drill and lose it at the end.
  it.each([
    ['the student', true],
    ['the teacher', false],
  ])('cancelled without a result: %s sees neither a start nor a wait', async (_who, canAct) => {
    await show({ canAct, status: 'cancelled' });
    expect(startLink()).not.toBeInTheDocument();
    expect(screen.queryByText('Awaiting the student’s result.')).not.toBeInTheDocument();
  });

  it('keeps showing a score, also after the assignment was cancelled', async () => {
    await show({ result: RESULT, status: 'cancelled' });
    expect(screen.getByText('Score 9/14 · December 24, 2026')).toBeInTheDocument();
    expect(startLink()).not.toBeInTheDocument();
  });

  it.each([
    ['completed', false],
    ['in_progress', true],
    ['overdue', true],
  ] as const)('with a score, %s: the student can play it again: %s', async (status, canPlay) => {
    await show({ result: RESULT, status });
    expect(screen.getByText('Score 9/14 · December 24, 2026')).toBeInTheDocument();
    expect(startLink() !== null).toBe(canPlay);
  });
});
