/** Three habit cards; step 2 shows the song status path instead of a chip. */
import { screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderServerTree as render } from '@/lib/testing/intl-test-utils';
import { HowItWorks } from './Landing.HowItWorks';

describe('HowItWorks', () => {
  it('renders the three steps under the #how-it-works anchor', async () => {
    const { container } = await render(<HowItWorks />);

    expect(container.querySelector('#how-it-works')).not.toBeNull();
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'Add students & lessons',
      'Teach — Strummy remembers',
      'Walk in ready',
    ]);
  });

  it('shows the status path from the shared dictionary labels', async () => {
    await render(<HowItWorks />);

    for (const label of ['To learn', 'Started', 'Remembered', 'Mastered']) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
  });
});
