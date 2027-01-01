/**
 * @jest-environment node
 *
 * drainNotificationQueue — the lease that keeps the dispatcher and the uwh
 * timer from draining the queue at the same time (PR #1230 review). The SQL
 * side (one winner among concurrent callers) is proven against a real
 * database in lib/testing/rls/__tests__/job-leases.rls.test.ts; here the
 * lease is an in-memory stand-in with the same contract.
 */

jest.mock('server-only', () => ({}));

jest.mock('@/lib/notifications/notification-logger', () => ({
  logError: jest.fn(),
  logInfo: jest.fn(),
}));
jest.mock('@/lib/notifications/billing-notices', () => ({ queueBillingNotices: jest.fn() }));
jest.mock('@/lib/services/notification-queue-processor', () => ({
  processQueuedNotifications: jest.fn(),
  retryFailedNotifications: jest.fn(),
}));

import { DRAIN_LEASE_NAME, DRAIN_LEASE_TTL_SECONDS, drainNotificationQueue } from './queue-drain';
import { queueBillingNotices } from '@/lib/notifications/billing-notices';
import { logError } from '@/lib/notifications/notification-logger';
import {
  processQueuedNotifications,
  retryFailedNotifications,
} from '@/lib/services/notification-queue-processor';
import type { createAdminClient } from '@/lib/supabase/admin';

// A stand-in client passed to drainNotificationQueue: only `rpc` is used.
const mockRpc = jest.fn();
const client = { rpc: mockRpc } as unknown as ReturnType<typeof createAdminClient>;

type LeaseArgs = { p_name: string; p_holder: string; p_ttl_seconds?: number };

/** In-memory lease: first holder wins until it releases (expiry is the DB's job). */
function useFakeLease(): Map<string, string> {
  const leases = new Map<string, string>();
  mockRpc.mockImplementation(async (fn: string, args: LeaseArgs) => {
    if (fn === 'try_acquire_job_lease') {
      if (leases.has(args.p_name)) return { data: false, error: null };
      leases.set(args.p_name, args.p_holder);
      return { data: true, error: null };
    }
    if (fn === 'release_job_lease') {
      const isHolder = leases.get(args.p_name) === args.p_holder;
      if (isHolder) leases.delete(args.p_name);
      return { data: isHolder, error: null };
    }
    throw new Error(`unexpected rpc ${fn}`);
  });
  return leases;
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 5));

beforeEach(() => {
  jest.clearAllMocks();
  (processQueuedNotifications as jest.Mock).mockResolvedValue({ processed: 3, failed: 0 });
  (retryFailedNotifications as jest.Mock).mockResolvedValue({
    retried: 1,
    failed: 0,
    deadLettered: 0,
  });
});

describe('drainNotificationQueue', () => {
  it('takes the lease, drains, retries and releases it', async () => {
    const leases = useFakeLease();
    const result = await drainNotificationQueue(50, client);

    expect(result).toEqual({
      skipped: false,
      queue: { processed: 3, failed: 0 },
      retry: { retried: 1, failed: 0, deadLettered: 0 },
    });
    expect(processQueuedNotifications).toHaveBeenCalledWith(50);
    expect(mockRpc).toHaveBeenCalledWith('try_acquire_job_lease', {
      p_name: DRAIN_LEASE_NAME,
      p_holder: expect.any(String),
      p_ttl_seconds: DRAIN_LEASE_TTL_SECONDS,
    });
    expect(leases.size).toBe(0);
  });

  it('queues billing notices first, and sends the rest when that fails', async () => {
    useFakeLease();
    (queueBillingNotices as jest.Mock).mockRejectedValueOnce(new Error('sales unreadable'));
    const result = await drainNotificationQueue(50, client);
    expect(queueBillingNotices).toHaveBeenCalledWith(client);
    expect(logError).toHaveBeenCalledWith('Failed to queue billing notices', expect.any(Error));
    expect(result.queue).toEqual({ processed: 3, failed: 0 });
  });

  it('lets only one of two simultaneous drains send', async () => {
    useFakeLease();
    (processQueuedNotifications as jest.Mock).mockImplementation(async () => {
      await tick(); // still draining when the second trigger arrives
      return { processed: 3, failed: 0 };
    });

    const [first, second] = await Promise.all([
      drainNotificationQueue(100, client),
      drainNotificationQueue(100, client),
    ]);

    expect([first.skipped, second.skipped].sort()).toEqual([false, true]);
    expect(processQueuedNotifications).toHaveBeenCalledTimes(1);
    expect(retryFailedNotifications).toHaveBeenCalledTimes(1);
  });

  it('runs again once the previous drain has finished', async () => {
    useFakeLease();
    await drainNotificationQueue(undefined, client);
    const again = await drainNotificationQueue(undefined, client);
    expect(again.skipped).toBe(false);
    expect(processQueuedNotifications).toHaveBeenCalledTimes(2);
  });

  it('releases the lease when the drain throws', async () => {
    const leases = useFakeLease();
    (processQueuedNotifications as jest.Mock).mockRejectedValue(new Error('boom'));
    await expect(drainNotificationQueue(undefined, client)).rejects.toThrow('boom');
    expect(leases.size).toBe(0);
  });

  it('uses a fresh holder per call, so one run never releases another', async () => {
    useFakeLease();
    await drainNotificationQueue(undefined, client);
    await drainNotificationQueue(undefined, client);
    const holders = mockRpc.mock.calls
      .filter(([fn]) => fn === 'try_acquire_job_lease')
      .map(([, args]) => (args as LeaseArgs).p_holder);
    expect(new Set(holders).size).toBe(2);
  });

  it('sends nothing and throws when the lease cannot be read (fail-closed)', async () => {
    mockRpc.mockResolvedValue({ data: null, error: { message: 'permission denied' } });
    await expect(drainNotificationQueue(undefined, client)).rejects.toThrow(
      /lease could not be acquired/
    );
    expect(processQueuedNotifications).not.toHaveBeenCalled();
  });

  it('keeps the drain result when the release fails (the lease expires on its own)', async () => {
    mockRpc.mockImplementation(async (fn: string) =>
      fn === 'try_acquire_job_lease'
        ? { data: true, error: null }
        : { data: null, error: { message: 'timeout' } }
    );
    const result = await drainNotificationQueue(undefined, client);
    expect(result.skipped).toBe(false);
  });

  it('keeps the lease longer than any route may run (maxDuration 60 s)', () => {
    expect(DRAIN_LEASE_TTL_SECONDS).toBeGreaterThan(60 * 2);
  });
});

describe('drainNotificationQueue when the queue cannot be read', () => {
  it('still runs the retries, releases the lease and rejects', async () => {
    const leases = useFakeLease();
    (processQueuedNotifications as jest.Mock).mockRejectedValue(new Error('unreadable queue'));

    await expect(drainNotificationQueue(50, client)).rejects.toThrow('unreadable queue');

    expect(retryFailedNotifications).toHaveBeenCalled();
    expect(leases.size).toBe(0);
  });
});
