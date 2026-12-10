import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { NextIntlClientProvider } from 'next-intl';

import enMessages from '@/messages/en.json';
import plMessages from '@/messages/pl.json';
import { NOTIFICATION_TYPE_INFO } from '@/types/notifications';
import UnsubscribePage from './page';
import { resolveUnsubscribeView } from './unsubscribe.helpers';

jest.mock('next/font/google', () => {
  const font = () => ({ variable: 'font-var' });
  return { Fraunces: font, Geist: font, Geist_Mono: font };
});

let mockUser: { id: string } | null = null;
jest.mock('@/lib/getUserWithRolesSSR', () => ({
  getUserWithRolesSSR: async () => ({ user: mockUser }),
}));

const SIGN_IN = '/sign-in?redirect=/dashboard/settings/notifications';

const renderPage = async (params: Record<string, string | string[]>, locale: 'pl' | 'en' = 'pl') =>
  render(
    <NextIntlClientProvider locale={locale} messages={locale === 'pl' ? plMessages : enMessages}>
      {await UnsubscribePage({ searchParams: Promise.resolve(params) })}
    </NextIntlClientProvider>
  );

describe('/unsubscribe', () => {
  beforeEach(() => {
    mockUser = null;
  });

  it('success with a known type, signed out: type frame and one sign-in button', async () => {
    await renderPage({ success: 'true', type: 'lesson_reminder_24h' });

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Wypisano z powiadomień');
    expect(screen.getByText('Przypomnienia o lekcji (24 h wcześniej)')).toBeInTheDocument();
    expect(screen.getByText(/Zmiana zdania\?/)).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Zaloguj się, żeby zmienić ustawienia' })
    ).toHaveAttribute('href', SIGN_IN);
    expect(screen.queryByRole('link', { name: 'Wróć do panelu' })).not.toBeInTheDocument();
    expect(document.querySelector('a[href="/dashboard"]')).toBeNull();
  });

  it('success with a known type, signed in: settings and dashboard buttons', async () => {
    mockUser = { id: 'u1' };
    await renderPage({ success: 'true', type: 'assignment_created' });

    expect(screen.getByRole('link', { name: 'Ustawienia powiadomień' })).toHaveAttribute(
      'href',
      '/dashboard/settings/notifications'
    );
    expect(screen.getByRole('link', { name: 'Wróć do panelu' })).toHaveAttribute(
      'href',
      '/dashboard'
    );
    expect(screen.queryByRole('link', { name: /Zaloguj się/ })).not.toBeInTheDocument();
  });

  it.each([[undefined], ['no_such_type']])(
    'success with type %p shows success without the type frame',
    async (type) => {
      mockUser = { id: 'u1' };
      await renderPage(type ? { success: 'true', type } : { success: 'true' });

      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Wypisano z powiadomień');
      expect(screen.getByText('Nie będziesz już dostawać tych e-maili.')).toBeInTheDocument();
      expect(screen.queryByText(/Zmiana zdania\?/)).not.toBeInTheDocument();
    }
  );

  it('does not accept inherited object keys as a type', async () => {
    await renderPage({ success: 'true', type: 'constructor' });
    expect(screen.getByText('Nie będziesz już dostawać tych e-maili.')).toBeInTheDocument();
  });

  it.each([
    ['missing_params', 'Nie udało się wypisać'],
    ['invalid_type', 'Nieznany rodzaj powiadomienia'],
    ['user_not_found', 'Nie znaleźliśmy konta'],
    ['update_failed', 'Coś poszło nie tak'],
    ['server_error', 'Coś poszło nie tak'],
    ['whatever', 'Coś poszło nie tak'],
  ])('error %s shows "%s" with the code, signed out', async (error, title) => {
    await renderPage({ error });

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(title);
    expect(screen.getByText(`kod: ${error}`)).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Zaloguj się, żeby zmienić ustawienia' })
    ).toHaveAttribute('href', SIGN_IN);
  });

  it('error, signed in, has both buttons; an unsafe code is not echoed', async () => {
    mockUser = { id: 'u1' };
    await renderPage({ error: '<b>x</b>' });

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Coś poszło nie tak');
    expect(screen.queryByText(/kod:/)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Wróć do panelu' })).toBeInTheDocument();
  });

  it('error wins over success', async () => {
    await renderPage({ success: 'true', type: 'lesson_recap', error: 'server_error' });
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Coś poszło nie tak');
  });

  it('no params: the account notice and sign-in button (signed out)', async () => {
    await renderPage({});

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Powiadomienia e-mail');
    expect(
      screen.getByRole('link', { name: 'Zaloguj się, żeby zmienić ustawienia' })
    ).toBeInTheDocument();
  });

  it('no params, signed in', async () => {
    mockUser = { id: 'u1' };
    await renderPage({});
    expect(screen.getByRole('link', { name: 'Ustawienia powiadomień' })).toBeInTheDocument();
  });

  it('renders in English', async () => {
    await renderPage({ success: 'true', type: 'lesson_recap' }, 'en');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'You have been unsubscribed'
    );
    expect(screen.getByText('Lesson recaps')).toBeInTheDocument();
  });

  it('takes the first value of a repeated parameter', () => {
    expect(resolveUnsubscribeView({ error: ['invalid_type', 'x'] })).toMatchObject({
      kind: 'error',
      messageKey: 'invalid_type',
    });
  });
});

describe('Unsubscribe messages', () => {
  const types = Object.keys(NOTIFICATION_TYPE_INFO);

  it.each([
    ['pl', plMessages],
    ['en', enMessages],
  ])('%s has a label and description for every NotificationType', (_locale, messages) => {
    const section = messages.Unsubscribe.types as Record<
      string,
      { label: string; description: string }
    >;
    expect(Object.keys(section).sort()).toEqual([...types].sort());
    for (const type of types) {
      expect(section[type].label).toBeTruthy();
      expect(section[type].description).toBeTruthy();
    }
  });
});
