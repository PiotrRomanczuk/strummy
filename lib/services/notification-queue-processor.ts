/**
 * Notification Queue Processor
 *
 * Handles processing of queued and failed notifications:
 * - Processing pending notifications from the queue
 * - Retrying failed notifications with exponential backoff
 * - Dead letter queue management
 */

import 'server-only';

import type { Enums } from '@/types/database.types';
import { createAdminClient } from '@/lib/supabase/admin';
import transporter, { isSmtpConfigured, MAIL_FROM, MAIL_REPLY_TO } from '@/lib/email/smtp-client';
import { getDeliverableEmail, undeliverableReason } from '@/lib/email/recipient';
import { checkRateLimit, checkSystemRateLimit } from '@/lib/email/rate-limiter';
import { outdatedReminderReason } from '@/lib/notifications/outdated-reminder';
import {
  getRetryableNotifications,
  updateNotificationRetry,
  processDeadLetterQueue,
  shouldMoveToDeadLetter,
  moveToDeadLetter,
} from '@/lib/email/retry-handler';
import { isAlreadyDelivered } from '@/lib/notifications/queue-dedup';
import { unpackTemplateData } from '@/lib/notifications/queue-notification';
import { logBatchProcessed, logError, logInfo } from '@/lib/notifications/notification-logger';
import { unsubscribeHeaders } from '@/lib/notifications/unsubscribe-link';
import type { NotificationType } from '@/types/notifications';
import { DEFAULT_LOCALE, isAppLocale, type AppLocale } from '@/i18n/locales';
import { checkUserPreference, sendNotification } from './notification-service';
import { isQueuedParentCopy } from './notification-guardian';
import { isStudentEmailEnabled, isStudentSideMail } from './student-email-gate';
import { logger } from '@/lib/logger';

interface QueuedNotification {
  id: string;
  notification_type: Enums<'notification_type'>;
  recipient_profile_id: string;
  template_data: Record<string, unknown>;
  entity_type: string | null;
  entity_id: string | null;
  priority: number;
}

async function getNotificationHtml(
  type: NotificationType,
  templateData: Record<string, unknown>,
  recipient: { id: string; full_name: string | null; email: string | null },
  locale: AppLocale = DEFAULT_LOCALE
): Promise<string> {
  const { renderNotificationHtml } = await import('@/lib/email/render-notification');
  return renderNotificationHtml(type, templateData, recipient, locale);
}

// ============================================================================
// QUEUE PROCESSING FUNCTIONS
// ============================================================================

/**
 * Process pending notifications from the queue. Throws when the queue cannot be
 * read: "nothing to send" and "could not look" must not end the same way.
 */
export async function processQueuedNotifications(
  batchSize: number = 100
): Promise<{ processed: number; failed: number }> {
  try {
    const supabase = createAdminClient();

    // Claim due pending notifications: a parallel drain skips claimed rows.
    const { data: rpcData, error: fetchError } = await supabase.rpc(
      'claim_pending_notifications' as never,
      { p_batch_size: batchSize } as never
    );
    const queuedNotifications = rpcData as QueuedNotification[] | null;

    if (fetchError) throw new Error('Failed to fetch queued notifications');

    if (!queuedNotifications || queuedNotifications.length === 0) {
      logInfo('No queued notifications to process');
      return { processed: 0, failed: 0 };
    }

    logInfo(`Processing ${queuedNotifications.length} queued notifications`);

    let processed = 0;
    let failed = 0;

    // Process each notification
    for (const notification of queuedNotifications) {
      try {
        if (await isAlreadyDelivered(notification)) {
          await supabase
            .from('notification_queue')
            .update({ status: 'cancelled', processed_at: new Date().toISOString() })
            .eq('id', notification.id);
          logInfo(
            `Skipped duplicate notification ${notification.id} — already sent for ${notification.entity_type}:${notification.entity_id}`
          );
          processed++;
          continue;
        }

        const outdated = await outdatedReminderReason(supabase, notification);
        if (outdated) {
          await supabase
            .from('notification_queue')
            .update({ status: 'cancelled', processed_at: new Date().toISOString() })
            .eq('id', notification.id);
          logInfo(`Cancelled reminder ${notification.id} — ${outdated}`);
          processed++;
          continue;
        }

        const result = await sendNotification({
          type: notification.notification_type as NotificationType,
          recipientUserId: notification.recipient_profile_id,
          ...unpackTemplateData(notification.template_data),
          entityType: notification.entity_type || undefined,
          entityId: notification.entity_id || undefined,
          priority: notification.priority,
          isGuardianCopy: isQueuedParentCopy(notification),
        });

        // Nobody was told. The row stays pending, and a later drain takes it
        // again once its claim has expired (claim_pending_notifications).
        if (result.errorCode === 'preference_unreadable') {
          failed++;
          continue;
        }

        // Update queue status
        await supabase
          .from('notification_queue')
          .update({
            status: result.isWithheld ? 'skipped' : result.success ? 'sent' : 'failed',
            processed_at: new Date().toISOString(),
          })
          .eq('id', notification.id);

        if (result.success) {
          processed++;
        } else {
          failed++;
        }
      } catch (error) {
        logError(
          `Failed to process notification ${notification.id}`,
          error instanceof Error ? error : new Error('Unknown error'),
          {
            notification_id: notification.id,
            profile_id: notification.recipient_profile_id,
            notification_type: notification.notification_type as NotificationType,
          }
        );
        failed++;

        // Mark as failed in queue
        await supabase
          .from('notification_queue')
          .update({
            status: 'failed',
            processed_at: new Date().toISOString(),
          })
          .eq('id', notification.id);
      }
    }

    logBatchProcessed('queue', processed, failed);

    return { processed, failed };
  } catch (error) {
    logError(
      'processQueuedNotifications error',
      error instanceof Error ? error : new Error('Unknown error')
    );
    throw error;
  }
}

/**
 * Retry failed notifications with exponential backoff
 */
export async function retryFailedNotifications(): Promise<{
  retried: number;
  failed: number;
  deadLettered: number;
}> {
  try {
    const supabase = createAdminClient();

    // Get notifications ready for retry (using retry handler). The dead-letter
    // step does not depend on that read, so it still runs before the failure.
    const failedNotifications = await getRetryableNotifications(50).catch(async (error) => {
      await processDeadLetterQueue();
      throw error;
    });

    if (!failedNotifications || failedNotifications.length === 0) {
      // Process dead letter queue if no retries
      const deadLettered = await processDeadLetterQueue();
      return { retried: 0, failed: 0, deadLettered };
    }

    let retried = 0;
    let failed = 0;

    for (const notification of failedNotifications) {
      try {
        // Check if should move to dead letter before retry
        if (shouldMoveToDeadLetter(notification)) {
          await moveToDeadLetter(notification.id, 'Maximum retry attempts exceeded');
          continue;
        }

        const outdated = await outdatedReminderReason(supabase, notification);
        if (outdated) {
          await supabase
            .from('notification_log')
            .update({ status: 'skipped', error_message: outdated })
            .eq('id', notification.id);
          continue;
        }

        // Get recipient info (include is_student for student email kill switch,
        // is_shadow + invite_email for the deliverable-email chokepoint)
        const { data: recipient } = await supabase
          .from('profiles')
          .select(
            'id, email, full_name, is_student, is_shadow, invite_email, is_development, is_active, deleted_at, locale'
          )
          .eq('id', notification.recipient_profile_id)
          .single();

        if (!recipient) {
          continue;
        }

        const locale = isAppLocale(recipient.locale) ? recipient.locale : DEFAULT_LOCALE;

        // Deliverable-email chokepoint: un-invited shadows are skipped (not
        // retried), never bounced to a placeholder address (spec 06 §6.2).
        // Demo/development accounts get no mail either (rule 29). Asked before the
        // student switch, which only holds a mail back: this one is closed for good.
        const deliverableProfile = {
          is_shadow: recipient.is_shadow ?? false,
          email: recipient.email,
          invite_email: recipient.invite_email ?? null,
          is_development: recipient.is_development,
          is_active: recipient.is_active,
          deleted_at: recipient.deleted_at,
        };
        const deliverableEmail = getDeliverableEmail(deliverableProfile);
        // Nor does a mail go out that the person has switched off since it failed.
        const isWanted = await checkUserPreference(
          notification.recipient_profile_id,
          notification.notification_type as NotificationType
        );
        if (!deliverableEmail || !isWanted) {
          const reason = undeliverableReason(deliverableProfile) ?? 'User preference disabled';
          logInfo(`Skipping notification ${notification.id} — ${reason}`);
          await supabase
            .from('notification_log')
            .update({ status: 'skipped', error_message: reason })
            .eq('id', notification.id);
          continue;
        }

        // Student email kill switch: skip retry for students when emails
        // disabled. A parent's copy (template_data.guardianFor) counts as student mail.
        const templateData = (notification.template_data ?? undefined) as
          Record<string, unknown> | undefined;
        const isGuardianCopy = Boolean(templateData?.guardianFor);
        if (
          isStudentSideMail(notification.notification_type, {
            isStudent: recipient.is_student,
            isGuardianCopy,
          }) &&
          !isStudentEmailEnabled(notification.notification_type, templateData)
        ) {
          logInfo(
            `Skipping retry for student notification ${notification.id} — student emails disabled`
          );
          await updateNotificationRetry(
            notification.id,
            'failed',
            notification.retry_count + 1,
            'Student emails disabled'
          );
          failed++;
          continue;
        }

        // Generate email content
        const htmlContent = await getNotificationHtml(
          notification.notification_type as NotificationType,
          notification.template_data as Record<string, unknown>,
          // profiles.email is nullable; deliverableEmail is the resolved,
          // non-placeholder address the guard above already proved exists.
          { id: recipient.id, full_name: recipient.full_name, email: deliverableEmail },
          locale
        );

        // Check rate limits before retry
        const userRL = await checkRateLimit(notification.recipient_profile_id);
        if (!userRL.allowed) {
          continue; // Skip this notification, try next
        }
        const systemRL = await checkSystemRateLimit();
        if (!systemRL.allowed) {
          break; // Stop all retries this cycle
        }

        // Check SMTP configuration
        if (!isSmtpConfigured()) {
          await updateNotificationRetry(
            notification.id,
            'failed',
            notification.retry_count + 1,
            'SMTP not configured'
          );
          failed++;
          continue;
        }

        // Attempt to send
        await transporter.sendMail({
          from: MAIL_FROM,
          replyTo: MAIL_REPLY_TO,
          to: deliverableEmail,
          subject: notification.subject,
          html: htmlContent,
          headers: unsubscribeHeaders(
            recipient.id,
            notification.notification_type as NotificationType,
            locale
          ),
        });

        // Update to sent (using retry handler)
        await updateNotificationRetry(notification.id, 'sent', notification.retry_count + 1);

        retried++;
      } catch (error) {
        logger.error(`Failed to retry notification ${notification.id}:`, error);
        const errorMessage = error instanceof Error ? error.message : 'Retry failed';

        // Increment retry count and update error (using retry handler)
        await updateNotificationRetry(
          notification.id,
          'failed',
          notification.retry_count + 1,
          errorMessage
        );

        failed++;
      }
    }

    logBatchProcessed('retry', retried, failed);

    // Process dead letter queue after retries
    const deadLettered = await processDeadLetterQueue();
    logBatchProcessed('dead_letter', deadLettered, 0);

    return { retried, failed, deadLettered };
  } catch (error) {
    logError(
      'retryFailedNotifications error',
      error instanceof Error ? error : new Error('Unknown error')
    );
    throw error;
  }
}
