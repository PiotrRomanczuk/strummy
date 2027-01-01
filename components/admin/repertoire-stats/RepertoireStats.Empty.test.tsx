import { act, fireEvent, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderServerTree, renderWithIntl } from '@/lib/testing/intl-test-utils';
import type { QualityReportInput } from '@/lib/repertoire-stats/quality-list';

import { RepertoireStats } from './RepertoireStats';
import { RepertoireStatsCopyLink } from './RepertoireStats.CopyLink';
import { parseStatsParams } from './repertoire-stats.helpers';

const NO_QUALITY = { suggestions: new Map(), ai: new Map() } as unknown as QualityReportInput;

describe('RepertoireStats with an empty library', () => {
  it('says the library has no songs and offers to add one', async () => {
    await renderServerTree(
      <RepertoireStats
        songs={[]}
        params={parseStatsParams({})}
        detail={null}
        quality={NO_QUALITY}
      />
    );
    expect(screen.getByText('The library has no songs yet.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Add a song' })).toHaveAttribute(
      'href',
      '/dashboard/songs/new'
    );
  });
});

describe('RepertoireStatsCopyLink', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    Object.assign(navigator, { clipboard: { writeText: jest.fn().mockResolvedValue(undefined) } });
  });
  afterEach(() => jest.useRealTimers());

  it('goes back from "Copied" to "Copy link" after two seconds', async () => {
    renderWithIntl(<RepertoireStatsCopyLink />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Copy link' }));
    });
    expect(screen.getByRole('button', { name: 'Copied' })).toBeInTheDocument();
    act(() => {
      jest.advanceTimersByTime(2000);
    });
    expect(screen.getByRole('button', { name: 'Copy link' })).toBeInTheDocument();
  });
});
