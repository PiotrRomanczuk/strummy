import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { NextIntlClientProvider } from 'next-intl';

import enMessages from '@/messages/en.json';
import plMessages from '@/messages/pl.json';

import { ApiKeyManager } from './ApiKeyManager';

const KEY = {
  id: 'k1',
  name: 'Mobile app',
  created_at: '2026-11-03T12:00:00Z',
  last_used_at: null,
  is_active: true,
};

const renderIn = (locale: 'en' | 'pl') =>
  render(
    <NextIntlClientProvider
      locale={locale}
      messages={locale === 'en' ? enMessages : plMessages}
      timeZone="Europe/Warsaw"
    >
      <ApiKeyManager />
    </NextIntlClientProvider>
  );

const ok = (body: unknown) => ({ ok: true, json: async () => body });

beforeEach(() => {
  global.fetch = jest.fn().mockResolvedValue(ok([KEY]));
});

describe('ApiKeyManager', () => {
  it('leaves the page title and description to the settings shell', async () => {
    renderIn('en');
    await screen.findAllByText('Mobile app');
    expect(screen.queryByRole('heading', { name: 'API Keys' })).not.toBeInTheDocument();
    expect(screen.queryByText(/programmatic access/)).not.toBeInTheDocument();
  });

  it('is in Polish for a Polish viewer, dates and sort labels included', async () => {
    renderIn('pl');
    await waitFor(() => expect(screen.getAllByText('Mobile app').length).toBeGreaterThan(0));
    expect(screen.getByText('Utwórz nowy klucz API')).toBeInTheDocument();
    expect(screen.getAllByText(/lis 2026/).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Nigdy').length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: 'Nazwa' })).toHaveAttribute(
      'href',
      expect.stringContaining('sort=name')
    );
    expect(screen.queryByRole('link', { name: 'Name' })).not.toBeInTheDocument();
  });

  it('no longer carries the old product name in either language', () => {
    expect(JSON.stringify(enMessages.Settings)).not.toMatch(/Guitar CRM/);
    expect(JSON.stringify(plMessages.Settings)).not.toMatch(/Guitar CRM/);
  });

  it('shows the empty state when there are no keys', async () => {
    global.fetch = jest.fn().mockResolvedValue(ok([]));
    renderIn('pl');
    expect(await screen.findByText('Nie masz jeszcze żadnych kluczy API')).toBeInTheDocument();
  });

  it('offers a retry when the list cannot be loaded', async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce({ ok: false, json: async () => ({}) })
      .mockResolvedValue(ok([KEY]));
    renderIn('pl');

    expect(await screen.findByText('Nie udało się pobrać kluczy API')).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Ponów' }));

    await waitFor(() => expect(screen.getAllByText('Mobile app').length).toBeGreaterThan(0));
    expect(screen.queryByText('Nie udało się pobrać kluczy API')).not.toBeInTheDocument();
  });

  describe('creating a key', () => {
    const create = async () => {
      const user = userEvent.setup();
      global.fetch = jest
        .fn()
        .mockResolvedValueOnce(ok([]))
        .mockResolvedValueOnce(ok({ ...KEY, id: 'k2', key: 'sk_live_secret', warning: 'EN text' }))
        .mockResolvedValue(ok([KEY]));
      renderIn('pl');
      await user.type(await screen.findByLabelText('Nazwa klucza'), 'Mobile app');
      await user.click(screen.getByRole('button', { name: 'Utwórz klucz API' }));
      await screen.findByText('sk_live_secret');
      return user;
    };

    it('shows the key once, with our own Polish warning', async () => {
      const user = await create();

      expect(
        screen.getByText('Zapisz go teraz. Nie będzie można zobaczyć go ponownie.')
      ).toBeInTheDocument();
      expect(screen.queryByText('EN text')).not.toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Zamknij' }));
      expect(screen.queryByText('sk_live_secret')).not.toBeInTheDocument();
    });

    it('copies the key to the clipboard', async () => {
      const writeText = jest.fn().mockResolvedValue(undefined);
      const user = await create();
      Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });

      await user.click(screen.getByRole('button', { name: 'Kopiuj klucz' }));

      expect(writeText).toHaveBeenCalledWith('sk_live_secret');
      expect(await screen.findByText('Klucz skopiowany do schowka')).toBeInTheDocument();
    });
  });

  describe('deleting a key', () => {
    const openDialog = async () => {
      const user = userEvent.setup();
      renderIn('pl');
      await screen.findAllByText('Mobile app');
      await user.click(screen.getAllByRole('button', { name: 'Usuń' })[0]);
      return { user, dialog: await screen.findByRole('alertdialog') };
    };

    it('asks in a dialog naming the key and deletes nothing before confirming', async () => {
      const { dialog } = await openDialog();

      expect(within(dialog).getByText('Usunąć klucz „Mobile app”?')).toBeInTheDocument();
      expect(global.fetch).toHaveBeenCalledTimes(1);
    });

    it('does nothing when the user cancels', async () => {
      const { user, dialog } = await openDialog();

      await user.click(within(dialog).getByRole('button', { name: 'Anuluj' }));

      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
      expect(global.fetch).toHaveBeenCalledTimes(1);
    });

    it('deletes the key after confirmation', async () => {
      const { user, dialog } = await openDialog();

      await user.click(within(dialog).getByRole('button', { name: 'Usuń klucz' }));

      await waitFor(() =>
        expect(global.fetch).toHaveBeenCalledWith('/api/api-keys/k1', { method: 'DELETE' })
      );
      expect(await screen.findByText('Klucz API został usunięty')).toBeInTheDocument();
    });
  });
});
