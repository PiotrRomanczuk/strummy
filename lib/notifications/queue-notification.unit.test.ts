import { queueNotification } from './queue-notification';
import { createAdminClient } from '@/lib/supabase/admin';

jest.mock('@/lib/notifications/notification-logger', () => ({
  logError: jest.fn(),
  logInfo: jest.fn(),
  logNotificationQueued: jest.fn(),
}));

type AdminClient = ReturnType<typeof createAdminClient>;
type InsertResult = {
  data: { id: string } | null;
  error: { code?: string; message: string } | null;
};

// A stand-in for the one chain queueNotification calls:
// from('notification_queue').insert(...).select('id').maybeSingle().
function clientReturning(result: InsertResult) {
  const maybeSingle = jest.fn().mockResolvedValue(result);
  const select = jest.fn().mockReturnValue({ maybeSingle });
  const insert = jest.fn().mockReturnValue({ select });
  const from = jest.fn().mockReturnValue({ insert });
  return { client: { from } as unknown as AdminClient, insert };
}

const params = {
  type: 'lesson_recap' as const,
  recipientUserId: 'profile-1',
  templateData: {},
  entityType: 'lesson',
  entityId: 'lesson-1',
};

describe('queueNotification', () => {
  it('returns the new row id when the insert succeeds', async () => {
    const { client, insert } = clientReturning({ data: { id: 'queue-1' }, error: null });
    const result = await queueNotification(params, client);
    expect(result).toEqual({ success: true, logId: 'queue-1' });
    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({ recipient_profile_id: 'profile-1', status: 'pending' })
    );
  });

  it("queues with the caller's priority and time", async () => {
    const { client, insert } = clientReturning({ data: { id: 'queue-1' }, error: null });
    const scheduledFor = new Date('2026-02-10T10:00:00Z');
    await queueNotification({ ...params, priority: 8, scheduledFor }, client);
    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({ priority: 8, scheduled_for: '2026-02-10T10:00:00.000Z' })
    );
  });

  it('queues for now at priority 5 when the caller names neither', async () => {
    jest.useFakeTimers({ now: new Date('2026-02-09T08:00:00Z') });
    const { client, insert } = clientReturning({ data: { id: 'queue-1' }, error: null });
    await queueNotification(params, client);
    jest.useRealTimers();
    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({ priority: 5, scheduled_for: '2026-02-09T08:00:00.000Z' })
    );
  });

  it('treats no row and no error (trigger dropped a duplicate) as skipped', async () => {
    const { client } = clientReturning({ data: null, error: null });
    await expect(queueNotification(params, client)).resolves.toEqual({
      success: true,
      skipped: true,
    });
  });

  it('treats a unique violation (23505, parallel insert) as skipped', async () => {
    const { client } = clientReturning({
      data: null,
      error: { code: '23505', message: 'duplicate key value' },
    });
    await expect(queueNotification(params, client)).resolves.toEqual({
      success: true,
      skipped: true,
    });
  });

  it('reports any other database error as a failure', async () => {
    const { client } = clientReturning({
      data: null,
      error: { code: '42501', message: 'permission denied' },
    });
    await expect(queueNotification(params, client)).resolves.toEqual({
      success: false,
      error: 'Failed to queue notification',
    });
  });
});
