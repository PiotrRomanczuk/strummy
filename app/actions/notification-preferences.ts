'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { runAction, type ActionCaller } from '@/lib/auth/action-auth';
import {
  NOTIFICATION_TYPE_INFO,
  type NotificationPreference,
  type NotificationType,
} from '@/types/notifications';
import { logger } from '@/lib/logger';

/**
 * Result type for server actions
 */
interface ActionResult<T = void> {
  success: boolean;
  data?: T;
  error?: string;
}

/** The settings hook reads `success`, so a refusal at the gate keeps this file's shape. */
const refused = (error: string) => ({ success: false as const, error });

const ALL_TYPES = Object.keys(NOTIFICATION_TYPE_INFO) as NotificationType[];

/**
 * The stored rows plus an entry for every type without one. A missing row means
 * "on" to everything that sends (`checkUserPreference`, `is_notification_enabled`),
 * so that is what the switch shows; the first change writes the row.
 */
function withMissingTypes(
  profileId: string,
  stored: NotificationPreference[]
): NotificationPreference[] {
  const known = new Set(stored.map((row) => row.notification_type));
  const missing = ALL_TYPES.filter((type) => !known.has(type)).map((type) => ({
    id: `unsaved-${type}`,
    profile_id: profileId,
    notification_type: type,
    enabled: true,
    created_at: '',
    updated_at: '',
  }));
  return [...stored, ...missing];
}

/** Upsert, not update: updating a type without a row changes nothing and reports success. */
async function saveSwitches(profileId: string, types: NotificationType[], enabled: boolean) {
  const supabase = await createClient();
  return supabase.from('notification_preferences').upsert(
    types.map((type) => ({ profile_id: profileId, notification_type: type, enabled })),
    { onConflict: 'profile_id,notification_type' }
  );
}

/**
 * Fetch all notification preferences for a user
 *
 * `profileId` is profiles.id — not the auth id. They differ for a student who
 * claimed a shadow profile, and preferences are keyed by profile_id.
 *
 * @param profileId - The profile to fetch preferences for
 * @returns Result with array of notification preferences
 */
export async function getUserNotificationPreferences(
  profileId: string
): Promise<ActionResult<NotificationPreference[]>> {
  return runAction(
    { name: 'getUserNotificationPreferences' },
    (caller) => readPreferences(caller, profileId),
    refused
  );
}

async function readPreferences(
  { profileId: ownProfileId, isAdmin }: ActionCaller,
  profileId: string
): Promise<ActionResult<NotificationPreference[]>> {
  // RLS check: Users can only access their own preferences.
  // Admins may access any user's preferences (RLS policy permits this).
  if (ownProfileId !== profileId && !isAdmin) {
    return { success: false, error: 'Unauthorized: Cannot access other users preferences' };
  }

  const supabase = await createClient();

  // Fetch preferences with RLS enforcement
  const { data, error } = await supabase
    .from('notification_preferences')
    .select('id, profile_id, notification_type, enabled, created_at, updated_at')
    .eq('profile_id', profileId)
    .order('notification_type', { ascending: true });

  if (error) {
    logger.error('Error fetching notification preferences:', error);
    return { success: false, error: 'Failed to fetch notification preferences' };
  }

  return { success: true, data: withMissingTypes(profileId, data) };
}

/**
 * Update a single notification preference
 *
 * @param profileId - The profile (profiles.id) whose preference to update
 * @param type - The notification type to update
 * @param enabled - Whether the notification should be enabled
 * @returns Result indicating success or failure
 */
export async function updateNotificationPreference(
  profileId: string,
  type: NotificationType,
  enabled: boolean
): Promise<ActionResult> {
  return runAction(
    { name: 'updateNotificationPreference', write: true },
    (caller) => setOne(caller, profileId, type, enabled),
    refused
  );
}

async function setOne(
  { profileId: ownProfileId }: ActionCaller,
  profileId: string,
  type: NotificationType,
  enabled: boolean
): Promise<ActionResult> {
  // RLS check: Users can only modify their own preferences
  if (ownProfileId !== profileId) {
    return { success: false, error: 'Unauthorized: Cannot modify other users preferences' };
  }

  // RLS ensures a user can only write their own rows
  const { error } = await saveSwitches(profileId, [type], enabled);

  if (error) {
    logger.error('Error updating notification preference:', error);
    return { success: false, error: 'Failed to update notification preference' };
  }

  revalidatePath('/dashboard/settings');

  return { success: true };
}

/**
 * Bulk enable or disable all notification preferences for a user
 *
 * @param profileId - The profile (profiles.id) whose preferences to update
 * @param enabled - Whether all notifications should be enabled or disabled
 * @returns Result indicating success or failure
 */
export async function updateAllNotificationPreferences(
  profileId: string,
  enabled: boolean
): Promise<ActionResult> {
  return runAction(
    { name: 'updateAllNotificationPreferences', write: true },
    (caller) => setAll(caller, profileId, enabled),
    refused
  );
}

async function setAll(
  { profileId: ownProfileId }: ActionCaller,
  profileId: string,
  enabled: boolean
): Promise<ActionResult> {
  // RLS check: Users can only modify their own preferences
  if (ownProfileId !== profileId) {
    return { success: false, error: 'Unauthorized: Cannot modify other users preferences' };
  }

  // RLS ensures a user can only write their own rows
  const { error } = await saveSwitches(profileId, ALL_TYPES, enabled);

  if (error) {
    logger.error('Error updating all notification preferences:', error);
    return { success: false, error: 'Failed to update all notification preferences' };
  }

  // Revalidate settings page to reflect changes
  revalidatePath('/dashboard/settings');

  return { success: true };
}
