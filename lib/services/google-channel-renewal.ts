import 'server-only';
import { getGoogleClientAdmin, stopCalendarWatch, watchCalendar } from '@/lib/google';
import { createLogger } from '@/lib/logger';
import type { createAdminClient } from '@/lib/supabase/admin';

const log = createLogger('webhook-renewal');

type Admin = ReturnType<typeof createAdminClient>;

/** The stored subscription whose Google channel is being replaced. */
export interface StoredChannel {
  id: string;
  user_id: string;
  channel_id: string;
  resource_id: string;
}

/** Best effort: a channel that keeps running until it expires must not fail the renewal. */
async function stopChannel(userId: string, channelId: string, resourceId: string): Promise<void> {
  try {
    await stopCalendarWatch(userId, channelId, resourceId, getGoogleClientAdmin);
  } catch (error) {
    log.warn('Could not stop a calendar channel; it runs until it expires', {
      userId,
      channelId,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
  }
}

/**
 * Opens a new Google channel for the subscription, stores it, and stops the
 * one it replaces. When it cannot be stored, the new channel is stopped and
 * the old one stays in use. Runs from cron, without a session, so the Google
 * tokens are read with the service role. Returns the new channel id.
 */
export async function replaceChannel(
  admin: Admin,
  old: StoredChannel,
  webhookUrl: string
): Promise<string> {
  const userId = old.user_id;
  const created = await watchCalendar(userId, webhookUrl, getGoogleClientAdmin);
  const { channelId, resourceId, expiration } = created;
  if (!channelId || !resourceId) {
    throw new Error('Failed to create new webhook: Missing required fields');
  }
  if (!expiration) {
    await stopChannel(userId, channelId, resourceId);
    throw new Error('Failed to create new webhook: Missing required fields');
  }

  const { error } = await admin
    .from('webhook_subscriptions')
    .update({
      channel_id: channelId,
      resource_id: resourceId,
      expiration,
      updated_at: new Date().toISOString(),
    })
    .eq('id', old.id);
  if (error) {
    await stopChannel(userId, channelId, resourceId);
    throw new Error(error.message);
  }

  await stopChannel(userId, old.channel_id, old.resource_id);
  return channelId;
}
