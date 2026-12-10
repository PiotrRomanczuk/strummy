import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { NextIntlClientProvider } from 'next-intl';
import plMessages from '@/messages/pl.json';
import type { AIDebugResponse, HealthResponse, ServiceCheck } from '@/types/health';
import { DebugDashboardClient } from './DebugDashboardClient';

const svc = (name: string, status: ServiceCheck['status']): ServiceCheck => ({
  name,
  status,
  latencyMs: 42,
  checkedAt: '2026-12-09T18:24:05.000Z',
});

const HEALTH = {
  overall: 'degraded',
  services: {
    supabaseLocal: svc('Baza danych', 'healthy'),
    supabaseRemote: svc('Zdalna', 'error'),
    spotify: svc('Spotify', 'healthy'),
    googleCalendar: svc('Kalendarz', 'healthy'),
    googleDrive: svc('Dysk', 'healthy'),
    gmailSmtp: svc('Poczta', 'degraded'),
    openrouter: svc('OpenRouter', 'healthy'),
    ollama: svc('Ollama', 'unconfigured'),
  },
  crons: [],
  checkedAt: '2026-12-09T18:24:05.000Z',
} as HealthResponse;

const AI = {
  providerFactory: {
    configuredProvider: 'openrouter',
    fallbackOrder: ['openrouter'],
    providers: [],
  },
  queue: {
    totalActiveRequests: 0,
    totalQueuedRequests: 0,
    config: { maxConcurrentPerUser: 2, maxQueueSize: 10, requestTimeout: 1000 },
  },
  rateLimits: { limits: { admin: { maxRequests: 60, windowMs: 60000 } }, activeBuckets: 0 },
  streamingAnalytics: {
    activeSessions: 0,
    aggregate: { totalSessions: 0, averageTTFT: 0, errorSessions: 0 },
  },
  agents: [],
  recentGenerations: [],
  note: 'x',
} as unknown as AIDebugResponse;

const json = (body: unknown) => Promise.resolve({ json: () => Promise.resolve(body) } as Response);

function mockFetch(handlers: { health: () => Promise<Response>; ai: () => Promise<Response> }) {
  global.fetch = jest.fn((url: RequestInfo | URL) =>
    String(url).includes('/api/health') ? handlers.health() : handlers.ai()
  ) as jest.Mock;
}

const renderPage = () =>
  render(
    <NextIntlClientProvider locale="pl" messages={plMessages}>
      <DebugDashboardClient />
    </NextIntlClientProvider>
  );

describe('DebugDashboardClient', () => {
  it('shows a skeleton on the first fetch, then the services and the empty AI history', async () => {
    mockFetch({ health: () => json(HEALTH), ai: () => json(AI) });
    renderPage();

    expect(screen.getByText('Sprawdzanie usług…')).toBeInTheDocument();
    expect(
      await screen.findByText('1 błąd · 1 spowolniona · 1 nieskonfigurowana · 5 sprawnych')
    ).toBeInTheDocument();
    expect(screen.queryByText('Sprawdzanie usług…')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Stan systemu' })).toBeInTheDocument();
    expect(screen.getAllByText('Nie zapisano jeszcze żadnego generowania.').length).toBeGreaterThan(
      0
    );
  });

  it('shows retry alerts for both failures and keeps the previous services with their time', async () => {
    let healthCalls = 0;
    mockFetch({
      health: () => (healthCalls++ === 0 ? json(HEALTH) : Promise.reject(new Error('down'))),
      ai: () => json({ error: 'forbidden' }),
    });
    renderPage();

    expect(await screen.findByText('Nie udało się pobrać danych o AI.')).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole('button', { name: 'Ponów' })[0]);

    await waitFor(() =>
      expect(
        screen.getByText(/Nie udało się sprawdzić usług\. Poprzedni wynik z /)
      ).toBeInTheDocument()
    );
    expect(screen.getAllByText('Baza danych').length).toBeGreaterThan(0);
  });
});
