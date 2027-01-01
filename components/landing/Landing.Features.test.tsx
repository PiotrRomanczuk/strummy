/** Four pillars; only the fretboard one links out, to the free public tool. */
import { screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderServerTree as render } from '@/lib/testing/intl-test-utils';
import { FeatureShowcases } from './Landing.Features';

describe('FeatureShowcases', () => {
  it('renders four numbered pillars under the #features anchor', async () => {
    const { container } = await render(<FeatureShowcases />);

    expect(container.querySelector('#features')).not.toBeNull();
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(4);
    expect(screen.getByText('01 · Students', { normalizer: (s) => s })).toBeInTheDocument();
    expect(screen.getAllByRole('img').length).toBeGreaterThanOrEqual(3);
  });

  it('links the fretboard pillar to /fretboard', async () => {
    await render(<FeatureShowcases />);

    expect(screen.getByRole('link', { name: 'Open the free fretboard →' })).toHaveAttribute(
      'href',
      '/fretboard'
    );
  });
});
