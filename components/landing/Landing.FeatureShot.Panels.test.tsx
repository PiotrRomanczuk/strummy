/** Repertoire, practice and notes panels: what they list, and the status that advances. */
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
    expect(to).toHaveClass('opacity-0', `${IN_VIEW}opacity-100`);
  });

  it('lists four songs, each row with its own key, artist and status', async () => {
    await render(<FeatureShotPanels />);

    expect(screen.getByText('Repertoire')).toBeInTheDocument();
    // Blackbird's row holds two statuses: the one it starts with and the one it moves to.
    for (const [key, title, artist, status] of [
      ['G', 'Blackbird', 'The Beatles', 'StartedRemembered'],
      ['C', 'Landslide', 'Fleetwood Mac', 'Remembered'],
      ['Am', 'Classical Gas', 'Mason Williams', 'To learn'],
      ['C', 'Dust in the Wind', 'Kansas', 'Mastered'],
    ]) {
      const row = screen.getByText(title).parentElement?.parentElement;
      expect(row?.textContent).toBe(`${key}${title}${artist}${status}`);
    }
  });

  it('shows a practice chart of fourteen days and the note of the last lesson', async () => {
    await render(<FeatureShotPanels />);

    // The chart is decoration, hidden from screen readers; one bar per day of its heading.
    const chart = screen.getByText('Practice · 14 days').nextElementSibling;
    expect(chart).toHaveAttribute('aria-hidden', 'true');
    expect(chart?.children).toHaveLength(14);
    expect(screen.getByText('Lesson notes · last session')).toBeInTheDocument();
    expect(screen.getByText(/Alternating bass pattern is solid at 60 BPM/)).toBeInTheDocument();
  });
});
