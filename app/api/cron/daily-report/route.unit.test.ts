/**
 * @jest-environment node
 *
 * GET /api/cron/daily-report: who may run it, and that it passes on what the
 * report said without ever answering 500 for a report that failed. The header
 * variants are in lib/auth/cron-auth.test.ts.
 */
import { runOncePerWindow } from '@/lib/cron/once-per-window';
import { sendAdminSongReport } from '@/lib/email/send-admin-report';
import { GET } from './route';

jest.mock('next/server', () => jest.requireActual('next/server'));
jest.mock('@/lib/email/send-admin-report', () => ({ sendAdminSongReport: jest.fn() }));
// Once-per-window mail guard — pass-through; its database behaviour is covered in
// lib/cron/once-per-window.rls.test.ts.
jest.mock('@/lib/cron/once-per-window', () => ({
  ...jest.requireActual('@/lib/cron/once-per-window'),
  runOncePerWindow: jest.fn(async ({ send }: { send: () => Promise<unknown> }) => ({
    skipped: false,
    result: await send(),
  })),
}));

const CRON_SECRET = 'test-cron-secret';

const run = (authorization?: string) =>
  GET(
    new Request('http://localhost/api/cron/daily-report', {
      headers: authorization === undefined ? {} : { authorization },
    })
  );
const runAsCron = () => run(`Bearer ${CRON_SECRET}`);

describe('GET /api/cron/daily-report', () => {
  const original = process.env.CRON_SECRET;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.CRON_SECRET = CRON_SECRET;
    jest.mocked(sendAdminSongReport).mockResolvedValue({ success: true });
  });

  afterAll(() => {
    if (original === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = original;
  });

  it.each([
    ['no authorization header', undefined],
    ['a wrong secret', 'Bearer wrong-secret'],
  ])('returns 401 and sends nothing with %s', async (_label, authorization) => {
    const response = await run(authorization);

    expect(response.status).toBe(401);
    expect(await response.text()).toBe('Unauthorized');
    expect(sendAdminSongReport).not.toHaveBeenCalled();
  });

  it('returns 500 and sends nothing when CRON_SECRET is not set', async () => {
    delete process.env.CRON_SECRET;

    expect((await runAsCron()).status).toBe(500);
    expect(sendAdminSongReport).not.toHaveBeenCalled();
  });

  it('returns 500 and sends nothing when CRON_SECRET is empty, even for an empty bearer', async () => {
    process.env.CRON_SECRET = '';

    expect((await run('Bearer ')).status).toBe(500);
    expect(sendAdminSongReport).not.toHaveBeenCalled();
  });

  it('sends the report once and returns 200 with success:true', async () => {
    const response = await runAsCron();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ success: true });
    expect(sendAdminSongReport).toHaveBeenCalledTimes(1);
  });

  it('returns 200 with success:false and the reason when the report is not sent', async () => {
    jest
      .mocked(sendAdminSongReport)
      .mockResolvedValue({ success: false, error: 'SMTP unavailable' });

    const response = await runAsCron();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ success: false, error: 'SMTP unavailable' });
  });

  it('returns 200 with a fixed message when the report throws', async () => {
    jest.mocked(sendAdminSongReport).mockRejectedValue(new Error('relation "songs" leaked'));

    const response = await runAsCron();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ success: false, error: 'Internal Server Error' });
  });

  it('answers skipped without sending when this window was already sent', async () => {
    jest
      .mocked(runOncePerWindow)
      .mockResolvedValueOnce({ skipped: true, reason: 'already_sent' } as never);

    const response = await runAsCron();

    expect(await response.json()).toEqual({ success: true, skipped: true, reason: 'already_sent' });
    expect(sendAdminSongReport).not.toHaveBeenCalled();
  });
});
