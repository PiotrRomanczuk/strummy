/**
 * runJob / beginDispatcherRun / summarizeResult without a database: the
 * cron_runs calls are replaced (their database side is in cron-runs.rls.test.ts).
 */

jest.mock('@/lib/cron/cron-runs', () => ({
  ...jest.requireActual('@/lib/cron/cron-runs'),
  beginCronRun: jest.fn(),
  finishCronRun: jest.fn(),
}));

import { beginCronRun, dailyWindowKey, finishCronRun, summarizeResult } from './cron-runs';
import { beginDispatcherRun, reportedFailure, runJob } from './run-job';

const ctx = { parentRunId: 'parent-1', windowKey: '2026-12-07' };

beforeEach(() => {
  jest.clearAllMocks();
  (beginCronRun as jest.Mock).mockResolvedValue({ acquired: true, runId: 'job-1', startedAt: 0 });
});

describe('summarizeResult', () => {
  it('keeps numbers and booleans two levels deep and drops everything else', () => {
    expect(
      summarizeResult({
        sent: 3,
        ok: true,
        note: 'x',
        rows: [{ email: 'a@b.c' }],
        queue: { processed: 2, failed: 0, ids: ['1'], deep: { n: 1 } },
        empty: { text: 'y' },
      })
    ).toEqual({ sent: 3, ok: true, queue: { processed: 2, failed: 0 } });
  });

  it('returns null for anything that is not a plain object', () => {
    expect(summarizeResult(undefined)).toBeNull();
    expect(summarizeResult([1, 2])).toBeNull();
    expect(summarizeResult('done')).toBeNull();
  });
});

it('dailyWindowKey is the UTC day', () => {
  expect(dailyWindowKey(new Date('2026-12-07T23:30:00-02:00'))).toBe('2026-12-08');
});

describe('reportedFailure', () => {
  it('reads success:false bodies, ignoring deliberate skips', () => {
    expect(reportedFailure({ success: false, error: 'boom' })).toBe('boom');
    expect(reportedFailure({ success: false })).toBe('job reported success: false');
    expect(reportedFailure({ success: false, skipped: true })).toBeNull();
    expect(reportedFailure({ success: true })).toBeNull();
    expect(reportedFailure(null)).toBeNull();
  });
});

describe('runJob', () => {
  it('records a successful job with its result', async () => {
    const result = await runJob({ name: 'daily-report', fn: async () => ({ sent: 1 }) }, ctx);
    expect(result).toMatchObject({ name: 'daily-report', status: 'success' });
    expect(beginCronRun).toHaveBeenCalledWith({
      job: 'daily-report',
      windowKey: '2026-12-07',
      parentRunId: 'parent-1',
    });
    expect(finishCronRun).toHaveBeenCalledWith(
      expect.objectContaining({ runId: 'job-1', status: 'success', result: { sent: 1 } })
    );
  });

  it('records a thrown error and a reported failure as errors', async () => {
    const thrown = await runJob(
      { name: 'a', fn: async () => Promise.reject(new Error('down')) },
      ctx
    );
    const reported = await runJob(
      { name: 'b', fn: async () => ({ success: false, error: 'no' }) },
      ctx
    );
    expect(thrown).toMatchObject({ status: 'error', error: 'down' });
    expect(reported).toMatchObject({ status: 'error', error: 'no' });
    expect(finishCronRun).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'error', error: 'down' })
    );
  });

  it('runs without history when the dispatcher run was not recorded or the row fails', async () => {
    await runJob({ name: 'a', fn: async () => 1 }, { parentRunId: null, windowKey: 'w' });
    expect(beginCronRun).not.toHaveBeenCalled();

    (beginCronRun as jest.Mock).mockRejectedValueOnce(new Error('db down'));
    const result = await runJob({ name: 'b', fn: async () => 1 }, ctx);
    expect(result.status).toBe('success');
    expect(finishCronRun).not.toHaveBeenCalled();
  });
});

describe('beginDispatcherRun', () => {
  it('returns the run id, skips while locked and fails open when unreachable', async () => {
    await expect(beginDispatcherRun('w')).resolves.toMatchObject({
      skipped: false,
      runId: 'job-1',
    });

    (beginCronRun as jest.Mock).mockResolvedValueOnce({
      acquired: false,
      runId: null,
      startedAt: 0,
    });
    await expect(beginDispatcherRun('w')).resolves.toEqual({ skipped: true });

    (beginCronRun as jest.Mock).mockRejectedValueOnce(new Error('db down'));
    await expect(beginDispatcherRun('w')).resolves.toMatchObject({ skipped: false, runId: null });
  });
});
