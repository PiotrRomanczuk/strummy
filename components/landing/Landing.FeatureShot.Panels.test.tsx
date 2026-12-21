/** Repertoire and practice panels: the status that advances and the bars that rise. */
import { screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderServerTree as render } from '@/lib/testing/intl-test-utils';
import { FeatureShotPanels } from './Landing.FeatureShot.Panels';

const IN_VIEW = 'group-data-[inview=true]/inview:';

describe('FeatureShotPanels', () => {
  it('shows the first song as started, with the next status waiting hidden', async () => {
    await render(<FeatureShotPanels />);

    const from = screen.getByText('Started');
    expect(from).not.toHaveAttribute('aria-hidden');
    expect(from).toHaveClass(`${IN_VIEW}opacity-0`);

    // "Remembered" is also Landslide's real status; the swapped-in copy is the hidden one.
    const [to, ...rest] = screen
      .getAllByText('Remembered')
      .filter((el) => el.getAttribute('aria-hidden') === 'true');
    expect(rest).toHaveLength(0);
    expect(to).toHaveClass('opacity-0', `${IN_VIEW}opacity-100`, 'motion-reduce:delay-0');
    expect(to.parentElement).toBe(from.parentElement);
  });

  it('keeps the other songs on a single status', async () => {
    await render(<FeatureShotPanels />);

    for (const status of ['To learn', 'Mastered']) {
      expect(screen.getByText(status).className).not.toContain('opacity-0');
    }
  });

  it('starts the fourteen practice bars flat, each with a later delay', async () => {
    const { container } = await render(<FeatureShotPanels />);

    const bars = [...container.querySelectorAll('.origin-bottom')];
    expect(bars).toHaveLength(14);
    for (const bar of bars) {
      expect(bar).toHaveClass('scale-y-0', `${IN_VIEW}scale-y-100`, 'motion-reduce:delay-0');
    }
    expect(bars[0]).toHaveClass('delay-[0ms]');
    expect(bars[13]).toHaveClass('delay-[650ms]');
  });
});
