import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { NextIntlClientProvider } from 'next-intl';

import enMessages from '@/messages/en.json';
import plMessages from '@/messages/pl.json';

import { RouteError, ROUTE_ERROR_PLACES } from './RouteError';

jest.mock('@/lib/logger', () => ({ logger: { error: jest.fn() } }));

function renderError(
  props: { digest?: string; place?: (typeof ROUTE_ERROR_PLACES)[number] },
  locale: 'pl' | 'en' = 'pl'
) {
  const retry = jest.fn();
  const error = Object.assign(new Error('boom'), { digest: props.digest });
  render(
    <NextIntlClientProvider locale={locale} messages={locale === 'en' ? enMessages : plMessages}>
      <RouteError error={error} retry={retry} place={props.place ?? 'lessons'} />
    </NextIntlClientProvider>
  );
  return { retry };
}

describe('RouteError', () => {
  it('shows the Polish title, both buttons and the digest in mono', () => {
    renderError({ digest: 'a1b2c3' });

    expect(
      screen.getByRole('heading', { name: 'Nie udało się wczytać lekcji' })
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Spróbuj ponownie' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Wróć do panelu' })).toHaveAttribute(
      'href',
      '/dashboard'
    );
    expect(screen.getByText('a1b2c3')).toHaveClass('font-[family-name:var(--mono)]');
  });

  it('omits the code sentence when there is no digest', () => {
    renderError({});

    expect(screen.queryByText('Podaj mu ten kod:', { exact: false })).not.toBeInTheDocument();
  });

  it('calls retry when the user clicks "Spróbuj ponownie"', () => {
    const { retry } = renderError({});

    fireEvent.click(screen.getByRole('button', { name: 'Spróbuj ponownie' }));

    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('renders in English', () => {
    renderError({ place: 'songs' }, 'en');

    expect(screen.getByRole('heading', { name: "Couldn't load songs" })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('has a translation for every place in both languages', () => {
    for (const messages of [plMessages, enMessages]) {
      const places = Object.keys(messages.RouteError.places);
      expect(places.sort()).toEqual([...ROUTE_ERROR_PLACES].sort());
    }
  });
});

describe('RouteError on the dashboard', () => {
  it('says the dashboard failed to load and offers a retry', () => {
    const { retry } = renderError({ place: 'dashboard' });

    expect(
      screen.getByRole('heading', { name: 'Nie udało się wczytać pulpitu' })
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Spróbuj ponownie' }));
    expect(retry).toHaveBeenCalledTimes(1);
  });
});
