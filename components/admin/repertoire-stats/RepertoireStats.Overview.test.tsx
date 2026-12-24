import { screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderServerTree } from '@/lib/testing/intl-test-utils';
import type { CollectionQuality } from '@/lib/data-quality/quality.types';
import { coverageOf } from '@/lib/repertoire-stats/coverage';
import type { QualityReportInput } from '@/lib/repertoire-stats/quality-list';
import { makeSong, TRACK_STATS } from '@/lib/repertoire-stats/repertoire-song.fixture';

import { RepertoireStatsFunnel, TRANSCRIPTION_TARGET } from './RepertoireStats.Funnel';
import { RepertoireStatsOverview } from './RepertoireStats.Overview';
import { parseStatsParams } from './repertoire-stats.helpers';

const rule = (ruleId: string, failing: number) => ({
  ruleId,
  dimension: 'completeness',
  weight: 2,
  isCritical: false,
  failing,
  applicable: 4,
  impact: failing * 2,
});

const SONGS = [
  makeSong('a', { stats: TRACK_STATS }),
  makeSong('b', { song: { youtube_url: null }, analysis: null }),
  makeSong('c'),
  makeSong('d'),
];

const QUALITY: QualityReportInput = {
  quality: {
    total: 4,
    averageScore: 78,
    bands: { good: 2, fair: 1, poor: 1 },
    records: [],
    fixQueue: [
      rule('song.listen-link', 3),
      rule('song.key', 2),
      rule('song.tempo', 1),
      rule('song.genre', 1),
    ],
  } as unknown as CollectionQuality,
  suggestions: new Map(),
};

describe('data coverage card', () => {
  it('shows each step with its label, count and percent on one line, as a bar', async () => {
    await renderServerTree(<RepertoireStatsFunnel coverage={coverageOf(SONGS)} />);
    expect(screen.getByRole('progressbar', { name: 'With a recording link' })).toBeInTheDocument();
    expect(screen.getAllByText('3 · 75%').length).toBeGreaterThan(0);
    expect(screen.getByText('4 · 100%')).toBeInTheDocument();
    expect(screen.getByText('1 · 25%')).toBeInTheDocument();
  });

  it('keeps the transcription target as text beside the waiting count, never inside a bar', async () => {
    await renderServerTree(<RepertoireStatsFunnel coverage={coverageOf(SONGS)} />);
    const target = screen.getByText(`· target ≈ ${TRANSCRIPTION_TARGET}`, { exact: false });
    expect(target).toBeInTheDocument();
    screen.getAllByRole('progressbar').forEach((bar) => {
      expect(bar).not.toContainElement(target);
      expect(bar.textContent).toBe('');
    });
  });
});

describe('RepertoireStatsOverview', () => {
  const render = () =>
    renderServerTree(
      <RepertoireStatsOverview songs={SONGS} params={parseStatsParams({})} quality={QUALITY} />
    );

  it('scores the data quality out of one number with the three bands as pills', async () => {
    await render();
    const card = screen.getByRole('heading', { name: 'Data quality' }).closest('section');
    expect(card).toHaveTextContent('78');
    expect(card).toHaveTextContent('average score');
    expect(within(card as HTMLElement).getByText('Good 2')).toBeInTheDocument();
    expect(within(card as HTMLElement).getByText('Needs work 1')).toBeInTheDocument();
    expect(within(card as HTMLElement).getByText('Poor 1')).toBeInTheDocument();
  });

  it('lists the three heaviest gaps with their counts, each linking to the filtered quality view', async () => {
    await render();
    const card = screen.getByRole('heading', { name: 'Gaps to fill' }).closest('section');
    const links = within(card as HTMLElement)
      .getAllByRole('link')
      .filter((link) => link.getAttribute('href')?.includes('view=quality'));
    expect(links).toHaveLength(3);
    expect(links[0]).toHaveTextContent('3');
    expect(links[0].getAttribute('href')).toContain('view=quality');
    expect(links[0].getAttribute('href')).toContain('rule=song.listen-link');
  });
});
