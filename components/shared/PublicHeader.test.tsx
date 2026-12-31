import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { NextIntlClientProvider } from 'next-intl';

import messages from '@/messages/en.json';
import { PublicHeader, type PublicHeaderProps } from './PublicHeader';

jest.mock('@/components/layout/LanguageToggle', () => ({
  LanguageToggle: () => <button>language</button>,
}));

const renderHeader = (props: PublicHeaderProps) =>
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <PublicHeader {...props} />
    </NextIntlClientProvider>
  );

describe('PublicHeader', () => {
  it('offers sign-in and the demo to a visitor', () => {
    renderHeader({ isSignedIn: false });

    expect(screen.getByTestId('public-home')).toHaveAttribute('href', '/');
    expect(screen.getByTestId('public-signin')).toHaveAttribute('href', '/sign-in');
    expect(screen.getByTestId('public-demo')).toHaveAttribute('href', '/sign-in?demo=true');
    expect(screen.queryByTestId('public-studio')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'language' })).toBeInTheDocument();
  });

  it('offers only the way back to a signed-in visitor', () => {
    renderHeader({ isSignedIn: true });

    expect(screen.getByTestId('public-studio')).toHaveAttribute('href', '/dashboard');
    expect(screen.queryByTestId('public-signin')).not.toBeInTheDocument();
    expect(screen.queryByTestId('public-demo')).not.toBeInTheDocument();
  });

  it('can leave a visitor with no way in but the language switch', () => {
    renderHeader({ isSignedIn: false, showSignIn: false, showDemo: false });

    expect(screen.queryByTestId('public-signin')).not.toBeInTheDocument();
    expect(screen.queryByTestId('public-demo')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'language' })).toBeInTheDocument();
  });

  it('keeps the way back for a signed-in visitor when sign-in is hidden', () => {
    renderHeader({ isSignedIn: true, showSignIn: false, showDemo: false });

    expect(screen.getByTestId('public-studio')).toHaveAttribute('href', '/dashboard');
  });

  it('takes page wording, a test-id prefix and can hide the language switch', () => {
    renderHeader({
      isSignedIn: false,
      labels: { demo: 'Try it' },
      testIdPrefix: 'fbp',
      showLanguage: false,
    });

    expect(screen.getByTestId('fbp-demo')).toHaveTextContent('Try it');
    expect(screen.queryByRole('button', { name: 'language' })).not.toBeInTheDocument();
  });
});
