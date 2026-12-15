import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { NextIntlClientProvider } from 'next-intl';

import messages from '@/messages/en.json';
import { FretboardPublic } from './FretboardPublic';

jest.mock('./Fretboard', () => ({ Fretboard: () => <div data-testid="fb-board" /> }));
jest.mock('@/components/layout/LanguageToggle', () => ({
  LanguageToggle: () => <button>language</button>,
}));

const renderPage = (props: { isSignedIn?: boolean; showLanguage?: boolean } = {}) =>
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <FretboardPublic {...props} />
    </NextIntlClientProvider>
  );

const href = (testId: string) => screen.getByTestId(testId).getAttribute('href');

describe('FretboardPublic', () => {
  it('sends a visitor to the demo or the interest form', () => {
    renderPage();

    expect(href('fbp-signin')).toBe('/sign-in');
    expect(href('fbp-demo')).toBe('/sign-in?demo=true');
    expect(href('fbp-cta-demo')).toBe('/sign-in?demo=true');
    expect(href('fbp-cta-secondary')).toBe('/for-teachers');
    expect(screen.queryByTestId('fbp-studio')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      messages.FretboardPublic.heading
    );
  });

  it('sends a signed-in visitor back to the dashboard', () => {
    renderPage({ isSignedIn: true });

    expect(href('fbp-studio')).toBe('/dashboard');
    expect(href('fbp-cta-studio')).toBe('/dashboard');
    expect(screen.queryByTestId('fbp-demo')).not.toBeInTheDocument();
    expect(screen.queryByTestId('fbp-cta-demo')).not.toBeInTheDocument();
  });

  it('hides the language switch when the link fixes the language', () => {
    renderPage({ showLanguage: false });

    expect(screen.queryByRole('button', { name: 'language' })).not.toBeInTheDocument();
  });
});
