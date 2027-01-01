/**
 * Component tests: the onboarding error boundary (design v2 1d).
 *
 * @see components/onboarding/OnboardingBoundary.tsx
 */
import React from 'react';
import { render as rawRender, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { NextIntlClientProvider } from 'next-intl';

import plMessages from '@/messages/pl.json';
import { OnboardingBoundary } from './OnboardingBoundary';

let shouldThrow = true;
const Bomb = () => {
  if (shouldThrow) throw new Error('internal detail the student must not read');
  return <p>wizard</p>;
};

const renderBoundary = () =>
  rawRender(
    <NextIntlClientProvider locale="pl" messages={plMessages}>
      <OnboardingBoundary>
        <Bomb />
      </OnboardingBoundary>
    </NextIntlClientProvider>
  );

describe('OnboardingBoundary', () => {
  let errorSpy: jest.SpyInstance;
  beforeEach(() => {
    shouldThrow = true;
    errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => errorSpy.mockRestore());

  it('shows a Polish error card without the technical message', () => {
    renderBoundary();

    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByText('Nie udało się wczytać konfiguracji')).toBeInTheDocument();
    expect(screen.getByText(/Twoje konto jest bezpieczne/)).toBeInTheDocument();
    expect(screen.queryByText(/internal detail/)).not.toBeInTheDocument();
  });

  it('offers sign-out through the server route', () => {
    renderBoundary();

    expect(screen.getByRole('link', { name: 'Wyloguj się' })).toHaveAttribute(
      'href',
      '/auth/signout'
    );
  });

  it('renders the wizard again after "Spróbuj ponownie" once the failure is gone', async () => {
    const user = userEvent.setup();
    renderBoundary();

    shouldThrow = false;
    await user.click(screen.getByRole('button', { name: 'Spróbuj ponownie' }));

    expect(screen.getByText('wizard')).toBeInTheDocument();
  });
});
