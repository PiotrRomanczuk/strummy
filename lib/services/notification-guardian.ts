import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { createLogger } from '@/lib/logger';
import { queueNotification } from '@/lib/notifications/queue-notification';
import {
  generateInAppContent,
  lessonMoment,
  type InAppContent,
} from '@/lib/services/notification-in-app-content';
import type {
  NotificationResult,
  NotificationType,
  SendNotificationParams,
} from '@/types/notifications';

const log = createLogger('notification-guardian');

/**
 * Notifications about lessons a linked parent also receives. A child booked by a
 * parent through Cal.com often has no email of their own, so without this copy
 * nobody hears about the lesson at all.
 */
export const PARENT_COPY_TYPES: ReadonlySet<NotificationType> = new Set<NotificationType>([
  'lesson_reminder_24h',
  'lesson_recap',
  'lesson_cancelled',
  'lesson_rescheduled',
  'credits_low',
  'package_expiring',
]);

/** Is this queue row a parent's copy that `sendParentCopy` put off? */
export function isQueuedParentCopy(row: {
  notification_type: NotificationType;
  template_data: Record<string, unknown> | null;
}): boolean {
  return PARENT_COPY_TYPES.has(row.notification_type) && 'guardianFor' in (row.template_data ?? {});
}

type Send = (params: SendNotificationParams) => Promise<NotificationResult>;

/** The parent to copy a student's notification to, or null when there is none. */
async function findParent(
  studentId: string
): Promise<{ parentId: string; parentName: string | null; childName: string | null } | null> {
  const admin = createAdminClient();
  const { data: student } = await admin
    .from('profiles')
    .select('full_name, parent_id')
    .eq('id', studentId)
    .maybeSingle();
  if (!student?.parent_id) return null;

  const { data: parent } = await admin
    .from('profiles')
    .select('id, full_name, is_parent')
    .eq('id', student.parent_id)
    .maybeSingle();
  // parent_id alone is not enough: only a profile flagged as a parent is one.
  if (!parent?.is_parent) return null;
  return { parentId: parent.id, parentName: parent.full_name, childName: student.full_name };
}

/**
 * Send the parent's copy of a student's lesson notification. The copy greets
 * the parent by name and says whose lesson it is; everything else — channel,
 * preferences, the student e-mail kill switch — is decided by `send` exactly
 * as for the student.
 *
 * Returns null when no copy applies (other type, no linked parent).
 *
 * Not deduplicated on purpose: a lesson moved twice is two notifications for
 * the parent as for the student. A queue retry re-sends only the one failed
 * log row (`retryFailedNotifications`), so it never re-creates the copy; a
 * failed parent mail is retried as its own row and, because it carries
 * `guardianFor`, obeys the student e-mail switch like any student mail.
 *
 * When the parent's preference cannot be read, the student's own is already out,
 * so only the copy goes to the queue for a later attempt. That result says
 * `skipped`: queued is not told.
 */
export async function sendParentCopy(
  params: SendNotificationParams,
  send: Send
): Promise<NotificationResult | null> {
  if (params.isGuardianCopy || !PARENT_COPY_TYPES.has(params.type)) return null;

  try {
    const parent = await findParent(params.recipientUserId);
    if (!parent) return null;

    const childName =
      (params.templateData.studentName as string | undefined) ?? parent.childName ?? '';
    const copy: SendNotificationParams = {
      ...params,
      recipientUserId: parent.parentId,
      isGuardianCopy: true,
      templateData: {
        ...params.templateData,
        studentName: parent.parentName ?? childName,
        guardianFor: childName,
      },
    };
    const result = await send(copy);
    if (result.errorCode !== 'preference_unreadable') return result;
    const queued = await queueNotification(copy);
    return queued.success ? { ...queued, skipped: true, isParentCopyQueued: true } : queued;
  } catch (error) {
    log.error('Failed to send the parent copy', {
      error,
      notification_type: params.type,
      entity_id: params.entityId,
    });
    return { success: false, error: 'Parent copy failed' };
  }
}

/**
 * The outcome of a student notification once the parent copy is counted: a
 * child with no address of their own whose parent got the message was
 * notified, so the queue must not retry (and re-send to the parent). Every
 * other student failure (SMTP error, rate limit, missing profile, log write
 * error) is returned unchanged — the student's mail never left. A copy that only
 * reached the queue is passed on as such, so nobody takes it for a delivered one.
 */
export function combineWithParentCopy(
  student: NotificationResult,
  parent: NotificationResult | null
): NotificationResult {
  if (!parent?.success) return student;
  if (student.success) {
    return parent.isParentCopyQueued ? { ...student, isParentCopyQueued: true } : student;
  }
  if (student.errorCode !== 'no_email_address') return student;
  return { ...parent, success: true };
}

/** What the parent's in-app row says: the child's lesson, linking to the family dashboard. */
export function guardianInAppContent(
  type: NotificationType,
  data: Record<string, unknown>
): InAppContent {
  const content = generateInAppContent(type, data);
  const child = (data.guardianFor as string | undefined) || 'Your child';
  const bodies: Partial<Record<NotificationType, string>> = {
    lesson_reminder_24h: `${child} has a lesson ${lessonMoment(data, 'the scheduled time')}`,
    lesson_recap: data.summary
      ? `Wiadomość od nauczyciela po lekcji: ${child}`
      : `Recap from ${child}'s lesson`,
    lesson_cancelled: `${child}'s lesson on ${data.lessonDate || 'the scheduled date'} has been cancelled`,
    credits_low: `${child}: paid lessons left: ${data.lessonsLeft ?? 0}`,
    package_expiring: `${child}: ${content.body}`,
    lesson_rescheduled: `${child}'s lesson has been moved to ${data.newDate || 'a new time'}`,
  };
  // A parent has no lesson pages; everything else about the child is on the family dashboard.
  const isBilling = type === 'credits_low' || type === 'package_expiring';
  const actionUrl = isBilling ? content.actionUrl : '/dashboard';
  return { ...content, body: bodies[type] ?? content.body, actionUrl };
}
