import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { NextIntlClientProvider } from 'next-intl';

import plMessages from '@/messages/pl.json';

import AdminError from './error';

jest.mock('@/lib/logger', () => ({ logger: { error: jest.fn() } }));

describe('admin error boundary', () => {
  it('renders the Polish error screen and retries', () => {
    const retry = jest.fn();
    render(
      <NextIntlClientProvider locale="pl" messages={plMessages}>
        <AdminError error={new Error('boom')} retry={retry} />
      </NextIntlClientProvider>
    );
    expect(
      screen.getByRole('heading', { name: 'Nie udało się wczytać panelu administratora' })
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Spróbuj ponownie' }));
    expect(retry).toHaveBeenCalled();
  });
});
