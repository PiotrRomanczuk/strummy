/**
 * Regression tests for GET /api/cron/daily-report.
 *
 * Trivial route (25 lines): verifies auth gating and that the route
 * forwards the result of sendAdminSongReport() without ever 500-ing.
 */

import { NextRequest } from 'next/server';
import { GET } from '@/app/api/cron/daily-report/route';

jest.mock('next/server', () => {
  class MockNextResponse {
    body: unknown;
    status: number;
    constructor(body: unknown, init?: { status?: number }) {
      this.body = body;
      this.status = init?.status ?? 200;
    }
    async json() {
      return this.body;
    }
    static json(data: unknown, init?: { status?: number }) {
      return { status: init?.status ?? 200, json: async () => data };
    }
  }
  class MockNextRequest {
    url: string;
    headers: Headers;
    constructor(url: string, init?: { headers?: HeadersInit }) {
      this.url = url;
      this.headers = new Headers(init?.headers);
    }
  }
  return { NextResponse: MockNextResponse, NextRequest: MockNextRequest };
});

jest.mock('@/lib/email/send-admin-report', () => ({
  sendAdminSongReport: jest.fn(),
}));

import { sendAdminSongReport } from '@/lib/email/send-admin-report';

const CRON_SECRET = 'test-cron-secret';

function makeRequest(): Request {
  return new NextRequest('http://localhost/api/cron/daily-report', {
    headers: { authorization: `Bearer ${CRON_SECRET}` },
  });
}

// Once-per-window mail guard — pass-through; database behaviour is covered in
// lib/cron/once-per-window.rls.test.ts.
jest.mock('@/lib/cron/once-per-window', () => ({
  ...jest.requireActual('@/lib/cron/once-per-window'),
  runOncePerWindow: jest.fn(async ({ send }: { send: () => Promise<unknown> }) => ({
    skipped: false,
    result: await send(),
  })),
}));
import { runOncePerWindow } from '@/lib/cron/once-per-window';

describe('GET /api/cron/daily-report', () => {
  const OLD_ENV = process.env;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...OLD_ENV, CRON_SECRET };
  });

  afterAll(() => {
    process.env = OLD_ENV;
  });

  it('returns 401 without a valid cron secret', async () => {
    const res = await GET(new NextRequest('http://localhost/api/cron/daily-report'));
    expect(res.status).toBe(401);
    expect(sendAdminSongReport).not.toHaveBeenCalled();
  });

  it('returns 200 with success:true when the report sends', async () => {
    (sendAdminSongReport as jest.Mock).mockResolvedValue({ success: true });

    const res = await GET(makeRequest());
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.success).toBe(true);
  });

  it('returns 200 with success:false when the report action fails', async () => {
    (sendAdminSongReport as jest.Mock).mockResolvedValue({
      success: false,
      error: 'SMTP unavailable',
    });

    const res = await GET(makeRequest());
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.success).toBe(false);
    expect(body.error).toBe('SMTP unavailable');
  });

  it('returns 200 (not 500) when sendAdminSongReport throws', async () => {
    (sendAdminSongReport as jest.Mock).mockRejectedValue(new Error('boom'));

    const res = await GET(makeRequest());
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.success).toBe(false);
  });
  it('answers skipped without sending when this window was already sent', async () => {
    (runOncePerWindow as jest.Mock).mockResolvedValueOnce({
      skipped: true,
      reason: 'already_sent',
    });
    const response = await GET(makeRequest());
    expect(await response.json()).toEqual({ success: true, skipped: true, reason: 'already_sent' });
    expect(sendAdminSongReport).not.toHaveBeenCalled();
  });
});
