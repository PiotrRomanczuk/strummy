/** Founder story and the beta card that follows it. */
import { screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderServerTree as render } from '@/lib/testing/intl-test-utils';
import { BetaCard } from './Landing.BetaCard';
import { FounderStory } from './Landing.Founder';

describe('FounderStory and BetaCard', () => {
  it('shows the portrait with its alt text and the byline', async () => {
    await render(<FounderStory />);

    expect(screen.getByRole('img')).toHaveAttribute('alt', expect.stringContaining('Piotr'));
    expect(screen.getByText('Warsaw, PL · Est. 2024')).toBeInTheDocument();
  });

  it('offers only the demo from the beta card', async () => {
    await render(<BetaCard />);

    expect(screen.getByRole('link', { name: 'See the demo' })).toHaveAttribute(
      'href',
      '/sign-in?demo=true'
    );
    expect(screen.getByRole('heading', { name: /Free while we.re in beta/ })).toBeInTheDocument();
  });
});

describe('FounderStory portrait', () => {
  it('is unscaled at rest, so the crop is right without JavaScript', async () => {
    await render(<FounderStory />);

    const portrait = screen.getByRole('img');
    expect(portrait.className).not.toMatch(/(^|\s)scale-/);
    expect(portrait).toHaveClass(
      'group-data-[inview=true]/inview:animate-[landing-settle_1.6s_ease-out]'
    );
  });
});
