/** Every footer link goes where its label says, and no label appears twice. */
import { screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderServerTree as render } from '@/lib/testing/intl-test-utils';
import { FinalCTA } from './Landing.FinalCTA';
import { LandingFooter } from './Landing.Footer';

const TARGETS: [string, string][] = [
  ['Features', '#features'],
  ['How it works', '#how-it-works'],
  ['Free fretboard', '/fretboard'],
  ['Sign in', '/sign-in'],
  ['See the demo', '/sign-in?demo=true'],
  ['Get in touch', '/for-teachers'],
  ['Beta notice', '/beta'],
  ['Privacy Policy', '/privacy'],
];

describe('LandingFooter', () => {
  it.each(TARGETS)('"%s" links to %s', async (name, href) => {
    await render(<LandingFooter />);
    expect(screen.getByRole('link', { name })).toHaveAttribute('href', href);
  });
});

describe('FinalCTA', () => {
  it('leads to the interest form, the demo and sign-in', async () => {
    await render(<FinalCTA />);

    expect(screen.getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual([
      '/for-teachers',
      '/sign-in?demo=true',
      '/sign-in',
    ]);
    expect(screen.getByTestId('landing-sign-in')).toHaveAttribute('href', '/sign-in');
  });
});
