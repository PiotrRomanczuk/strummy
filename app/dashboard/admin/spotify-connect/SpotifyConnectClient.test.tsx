import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { NextIntlClientProvider } from 'next-intl';

import plMessages from '@/messages/pl.json';
import { SpotifyConnectClient } from './SpotifyConnectClient';

let mockParams = new URLSearchParams();
jest.mock('next/navigation', () => ({ useSearchParams: () => mockParams }));
jest.mock('./actions', () => ({ consumeSpotifyRefreshToken: jest.fn() }));
jest.mock('next/image', () => ({
  __esModule: true,
  // eslint-disable-next-line @next/next/no-img-element
  default: ({ alt, src }: { alt: string; src: string }) => <img alt={alt} src={src} />,
}));

import { consumeSpotifyRefreshToken } from './actions';

const DUMMY = 'dummy-value-1';
const track = {
  id: '1',
  title: 'Wonderwall',
  artist: 'Oasis',
  album: 'Morning Glory',
  url: 'https://example.test/t',
  coverUrl: 'https://i.scdn.co/image/x',
  isPlaying: true,
};

function mockFetch(impl: () => Promise<unknown>) {
  global.fetch = jest.fn(impl) as unknown as typeof fetch;
}
const json = (status: number, body: unknown) =>
  Promise.resolve({
    status,
    ok: status >= 200 && status < 300,
    json: () => Promise.resolve(body),
  });

function renderPage() {
  return render(
    <NextIntlClientProvider locale="pl" messages={plMessages}>
      <SpotifyConnectClient />
    </NextIntlClientProvider>
  );
}

describe('SpotifyConnectClient', () => {
  beforeEach(() => {
    mockParams = new URLSearchParams();
    jest.clearAllMocks();
  });

  it('shows a skeleton and "Sprawdzanie…" until the first fetch settles', async () => {
    mockFetch(() => new Promise(() => {}));
    renderPage();
    expect(screen.getByTestId('spotify-status')).toHaveTextContent('Sprawdzanie…');
    expect(screen.getByTestId('spotify-skeleton')).toBeInTheDocument();
    expect(screen.queryByText('Niepołączone')).not.toBeInTheDocument();
  });

  it('offers to connect when the API answers 503', async () => {
    mockFetch(() => json(503, {}));
    renderPage();
    expect(await screen.findByText('Połącz ze Spotify')).toHaveAttribute(
      'href',
      '/api/spotify/authorize'
    );
  });

  it('shows the playing track when connected', async () => {
    mockFetch(() => json(200, { playing: true, track }));
    renderPage();
    expect(await screen.findByText('Wonderwall')).toBeInTheDocument();
    expect(screen.getByText('Połączono')).toBeInTheDocument();
  });

  it.each([502, 401, 403])(
    'shows an error, not "Połączono", when the API answers %i',
    async (code) => {
      mockFetch(() => json(code, { error: 'x' }));
      renderPage();
      expect(
        await screen.findByText(
          'Spotify odpowiedziało błędem. Połącz konto ponownie albo spróbuj później.'
        )
      ).toBeInTheDocument();
      expect(screen.queryByText('Połączono')).not.toBeInTheDocument();
      expect(screen.queryByText('Nic teraz nie gra na Spotify.')).not.toBeInTheDocument();
    }
  );

  it('says nothing is playing when connected without a track', async () => {
    mockFetch(() => json(200, { playing: false }));
    renderPage();
    expect(await screen.findByText('Nic teraz nie gra na Spotify.')).toBeInTheDocument();
  });

  it('shows the network error', async () => {
    mockFetch(() => Promise.reject(new Error('offline')));
    renderPage();
    expect(await screen.findByText('Nie udało się połączyć ze Spotify.')).toBeInTheDocument();
  });

  it('shows the OAuth error with a reconnect button', async () => {
    mockParams = new URLSearchParams('error=access_denied');
    mockFetch(() => json(503, {}));
    renderPage();
    expect(await screen.findByText('Błąd autoryzacji')).toBeInTheDocument();
    expect(await screen.findByText('Połącz ponownie')).toBeInTheDocument();
  });

  it('keeps the token out of the DOM until "Pokaż", and copies without revealing', async () => {
    mockParams = new URLSearchParams('success=1');
    (consumeSpotifyRefreshToken as jest.Mock).mockResolvedValue(DUMMY);
    mockFetch(() => json(200, { playing: false }));
    const user = userEvent.setup();
    const writeText = jest.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    renderPage();

    await screen.findByTestId('spotify-token-card');
    expect(screen.queryByText(DUMMY)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Kopiuj' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(expect.stringContaining(DUMMY)));
    expect(screen.queryByText(DUMMY)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Pokaż' }));
    expect(screen.getByText(DUMMY)).toBeInTheDocument();
  });
});
