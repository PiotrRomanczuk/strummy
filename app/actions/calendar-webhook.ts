'use server';

import { createClient } from '@/lib/supabase/server';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { watchCalendar } from '@/lib/google';
import { getAppConfig } from '@/lib/config';
import { logger } from '@/lib/logger';

type ServerClient = Awaited<ReturnType<typeof createClient>>;

/**
 * A channel that has not expired already delivers changes: registering another one
 * would add a second subscription row and double every notification.
 */
async function hasActiveChannel(supabase: ServerClient, authUserId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from('webhook_subscriptions')
    .select('id')
    .eq('user_id', authUserId)
    .eq('provider', 'google_calendar')
    .gt('expiration', Date.now())
    .limit(1);
  if (error) throw error;
  return Boolean(data?.length);
}

export async function enableCalendarWebhook() {
  const { user, isTeacher } = await getUserWithRolesSSR();

  if (!user || !isTeacher) {
    return { success: false, error: 'Unauthorized' };
  }

  const { apiUrl } = getAppConfig();
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || apiUrl?.replace(/\/$/, '');

  if (!appUrl) {
    logger.error('Missing NEXT_PUBLIC_APP_URL or NEXT_PUBLIC_API_BASE_URL');
    return { success: false, error: 'Server configuration error: Missing App URL' };
  }

  // Google Webhooks require HTTPS. Localhost is not supported without a tunnel (e.g. ngrok).
  if (appUrl.includes('localhost') && !appUrl.includes('ngrok')) {
    logger.warn('Google Calendar Webhooks require HTTPS and a public URL. Localhost will fail.');
    // We can return a specific error to the UI so the user knows they need a tunnel
    return {
      success: false,
      error:
        'Google Webhooks require a public HTTPS URL. Please use ngrok or deploy to a public server.',
    };
  }

  const webhookUrl = `${appUrl}/api/webhooks/google-calendar`;

  try {
    const supabase = await createClient();
    if (await hasActiveChannel(supabase, user.id)) return { success: true };

    const { channelId, resourceId, expiration } = await watchCalendar(user.id, webhookUrl);

    if (!channelId || !resourceId) {
      throw new Error('Failed to register webhook');
    }

    // Store subscription
    const { error } = await supabase.from('webhook_subscriptions').insert({
      user_id: user.id,
      provider: 'google_calendar',
      channel_id: channelId,
      resource_id: resourceId,
      expiration: expiration || Date.now() + 7 * 24 * 60 * 60 * 1000, // Default 7 days
    });

    if (error) throw error;

    return { success: true };
  } catch (error) {
    logger.error('Error enabling webhook:', error);
    return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
  }
}
