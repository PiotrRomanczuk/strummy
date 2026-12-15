import { isoWeekWindowKey, outcomeToJobResult, runOncePerWindow } from './once-per-window';
import { beginCronRun, finishCronRun } from '@/lib/cron/cron-runs';

jest.mock('server-only', () => ({}));
jest.mock('@/lib/supabase/admin', () => ({ createAdminClient: jest.fn() }));
jest.mock('@/lib/cron/cron-runs', () => ({
  beginCronRun: jest.fn(),
  finishCronRun: jest.fn(),
}));

const begin = beginCronRun as jest.Mock;
const finish = finishCronRun as jest.Mock;

type Read = { data: unknown[] | null; error: { message: string } | null };

/** Minimal chain for `.from().select().eq().eq().eq().limit()` */
function clientWith(result: Read) {
  const chain: Record<string, unknown> = {};
  for (const m of ['select', 'eq']) chain[m] = jest.fn(() => chain);
  chain.limit = jest.fn(async () => result);
  return { from: jest.fn(() => chain) } as never;
}

const EMPTY: Read = { data: [], error: null };
const READ_FAILS: Read = { data: null, error: { message: 'read failed' } };

const input = (over = {}) => ({
  name: 'daily-report',
  windowKey: '2026-12-15',
  send: jest.fn(async () => ({ ok: true })),
  isSent: (r: { ok: boolean }) => r.ok,
  ...over,
});

const closedWith = (fields: Record<string, unknown>) =>
  expect(finish).toHaveBeenCalledWith(expect.objectContaining(fields), expect.anything());

beforeEach(() => {
  jest.clearAllMocks();
  begin.mockResolvedValue({ acquired: true, runId: 'r1', startedAt: 1 });
  finish.mockResolvedValue(undefined);
});

describe('isoWeekWindowKey', () => {
  it('formats the ISO week', () => {
    expect(isoWeekWindowKey(new Date('2026-12-14T10:00:00Z'))).toBe('2026-W51');
    expect(isoWeekWindowKey(new Date('2027-01-01T10:00:00Z'))).toBe('2026-W53');
  });
});

describe('outcomeToJobResult', () => {
  it('flattens skipped and sent outcomes', () => {
    expect(outcomeToJobResult({ skipped: true, reason: 'already_sent' })).toEqual({
      success: true,
      skipped: true,
      reason: 'already_sent',
    });
    expect(outcomeToJobResult({ skipped: false, result: { success: false } })).toEqual({
      success: false,
    });
  });
});

describe('runOncePerWindow', () => {
  it('skips when the lock is not acquired', async () => {
    begin.mockResolvedValue({ acquired: false, runId: null, startedAt: 1 });
    const i = input();
    expect(await runOncePerWindow(i, clientWith(EMPTY))).toEqual({
      skipped: true,
      reason: 'in_progress',
    });
    expect(i.send).not.toHaveBeenCalled();
  });

  it('skips and closes the row when the window was already sent', async () => {
    const i = input();
    const out = await runOncePerWindow(i, clientWith({ data: [{ id: 'x' }], error: null }));
    expect(out).toEqual({ skipped: true, reason: 'already_sent' });
    expect(i.send).not.toHaveBeenCalled();
    closedWith({ runId: 'r1', status: 'skipped' });
  });

  it('sends and records success', async () => {
    const out = await runOncePerWindow(input(), clientWith(EMPTY));
    expect(out).toEqual({ skipped: false, result: { ok: true } });
    closedWith({ status: 'success' });
  });

  it('records error when isSent is false', async () => {
    await runOncePerWindow(
      input({ send: jest.fn(async () => ({ ok: false })) }),
      clientWith(EMPTY)
    );
    closedWith({ status: 'error' });
  });

  it('records error and rethrows when send throws', async () => {
    const i = input({ send: jest.fn().mockRejectedValue(new Error('boom')) });
    await expect(runOncePerWindow(i, clientWith(EMPTY))).rejects.toThrow('boom');
    closedWith({ status: 'error', error: 'boom' });
  });

  it('records a generic message when a non-Error is thrown', async () => {
    const i = input({ send: jest.fn().mockRejectedValue('x') });
    await expect(runOncePerWindow(i, clientWith(EMPTY))).rejects.toBe('x');
    closedWith({ error: 'send failed' });
  });

  describe('fail open', () => {
    it('sends without a row when beginCronRun throws', async () => {
      begin.mockRejectedValue(new Error('db down'));
      const out = await runOncePerWindow(input(), clientWith(EMPTY));
      expect(out).toEqual({ skipped: false, result: { ok: true } });
      expect(finish).not.toHaveBeenCalled();
    });

    it('rethrows a send failure without a row', async () => {
      begin.mockRejectedValue(new Error('db down'));
      const i = input({ send: jest.fn().mockRejectedValue(new Error('smtp')) });
      await expect(runOncePerWindow(i, clientWith(EMPTY))).rejects.toThrow('smtp');
      expect(finish).not.toHaveBeenCalled();
    });

    it('closes the held row as success when the window read fails and the send works', async () => {
      const out = await runOncePerWindow(input(), clientWith(READ_FAILS));
      expect(out).toEqual({ skipped: false, result: { ok: true } });
      closedWith({ runId: 'r1', status: 'success' });
    });

    it('closes the held row as error when the send reports not sent', async () => {
      const i = input({ send: jest.fn(async () => ({ ok: false })) });
      await runOncePerWindow(i, clientWith(READ_FAILS));
      closedWith({ status: 'error' });
    });

    it('closes the held row as error and rethrows when the send throws', async () => {
      const i = input({ send: jest.fn().mockRejectedValue(new Error('smtp')) });
      await expect(runOncePerWindow(i, clientWith(READ_FAILS))).rejects.toThrow('smtp');
      closedWith({ status: 'error', error: 'smtp' });
    });

    it('uses a generic message for a non-Error throw with a held row', async () => {
      const i = input({ send: jest.fn().mockRejectedValue('x') });
      await expect(runOncePerWindow(i, clientWith(READ_FAILS))).rejects.toBe('x');
      closedWith({ error: 'send failed' });
    });
  });
});
