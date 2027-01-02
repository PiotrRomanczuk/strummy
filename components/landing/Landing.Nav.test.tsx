/** Nav bar (desktop) and the phone menu: every destination is reachable from one of them. */
import { fireEvent, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderServerTree as render } from '@/lib/testing/intl-test-utils';
import { LandingNav } from './Landing.Nav';

const mockUpdateLocale = jest.fn();
const mockRefresh = jest.fn();

jest.mock('@/app/actions/profile-settings', () => ({
  updateLocaleAction: (...args: unknown[]) => mockUpdateLocale(...args),
}));
jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh: mockRefresh }) }));

const hrefs = (root: HTMLElement) =>
  within(root)
    .getAllByRole('link')
    .map((a) => a.getAttribute('href'));

describe('LandingNav', () => {
  beforeEach(() => jest.clearAllMocks());

  it('has one demo button, sign-in and the section anchors', async () => {
    await render(<LandingNav />);
    const bar = screen.getByTestId('landing-nav');

    expect(hrefs(bar).filter((h) => h === '/sign-in?demo=true')).toHaveLength(1);
    expect(hrefs(bar)).toEqual(
      expect.arrayContaining(['#features', '#how-it-works', '#for-teachers', '/sign-in'])
    );
  });

  it('keeps a sign-in link in the bar at every width, outside the phone menu', async () => {
    await render(<LandingNav />);
    const link = within(screen.getByTestId('landing-nav')).getByRole('link', { name: 'Sign in' });

    // Nothing between the link and the bar hides it below a width.
    for (let node: HTMLElement | null = link; node; node = node.parentElement) {
      expect(node.className).not.toMatch(/(^|\s)(max-\S+:)?hidden(\s|$)/);
    }
  });

  it('opens a menu with anchors, the free fretboard, demo and sign-in, then closes', async () => {
    await render(<LandingNav />);
    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    const menu = screen.getByRole('dialog');

    expect(hrefs(menu)).toEqual([
      '#features',
      '#how-it-works',
      '#for-teachers',
      '/fretboard',
      '/sign-in?demo=true',
      '/sign-in',
    ]);

    // The first "Close" is ours; the sheet's built-in one is hidden by CSS.
    fireEvent.click(within(menu).getAllByRole('button', { name: 'Close' })[0]);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('switches the language from the menu and ignores the current one', async () => {
    await render(<LandingNav />);
    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));

    fireEvent.click(screen.getByRole('button', { name: 'English' }));
    expect(mockUpdateLocale).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Polski' }));
    expect(mockUpdateLocale).toHaveBeenCalledWith('pl');
  });
});
