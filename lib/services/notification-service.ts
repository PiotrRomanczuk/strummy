/**
 * Notification Service
 *
 * Core service for sending email notifications with:
 * - User preference checking
 * - Notification queuing
 * - Retry logic with exponential backoff
 * - Comprehensive logging
 */

import 'server-only';

import { createAdminClient } from '@/lib/supabase/admin';
import transporter, { isSmtpConfigured, MAIL_FROM, MAIL_REPLY_TO } from '@/lib/email/smtp-client';
import { getDeliverableEmail, undeliverableReason, withheldReason } from '@/lib/email/recipient';
import { checkRateLimit, checkSystemRateLimit } from '@/lib/email/rate-limiter';
import {
  logNotificationSent,
  logNotificationFailed,
  logNotificationSkipped,
  logError,
} from '@/lib/notifications/notification-logger';
import { unsubscribeHeaders } from '@/lib/notifications/unsubscribe-link';
import { createInAppNotification } from '@/lib/services/in-app-notification-service';
import {
  generateInAppContent,
  getPriorityForType,
} from '@/lib/services/notification-in-app-content';
import {
  getDeliveryChannel,
  getNotificationSubject,
  getNotificationHtml,
} from '@/lib/services/notification-helpers';
import { DEFAULT_LOCALE, isAppLocale } from '@/i18n/locales';
import type {
  NotificationType,
  SendNotificationParams,
  NotificationResult,
} from '@/types/notifications';
import type { Json } from '@/types/database.types';
import { LESSON_CHANGE_TYPES } from '@/lib/notifications/lesson-change';
import { isStudentEmailEnabled, isStudentSideMail } from './student-email-gate';
import {
  combineWithParentCopy,
  guardianInAppContent,
  sendParentCopy,
} from './notification-guardian';

// ============================================================================
// STUDENT EMAIL KILL SWITCH — lib/services/student-email-gate.ts
// ============================================================================

// ============================================================================
// MAIN NOTIFICATION FUNCTIONS
// ============================================================================

/**
 * Send a notification immediately (checks preferences, logs attempt)
 * Supports dual-channel routing: email, in-app, or both
 */
export async function sendNotification(
  params: SendNotificationParams
): Promise<NotificationResult> {
  const result = await sendToRecipient(params);
  // Nobody is notified about somebody who has left, the parent included.
  if (result.isWithheld) return result;
  // Nothing went out: the next attempt sends both, so the parent is not told twice.
  if (result.errorCode === 'preference_unreadable') return result;
  const parentCopy = await sendParentCopy(params, sendToRecipient);
  return combineWithParentCopy(result, parentCopy);
}

/** One recipient, one notification: preferences, channel, in-app row, e-mail. */
async function sendToRecipient(params: SendNotificationParams): Promise<NotificationResult> {
  const { type, recipientUserId, templateData, entityType, entityId, alwaysInApp } = params;

  try {
    const supabase = createAdminClient();

    // 1. Get recipient info (include is_student for student email kill switch)
    const { data: recipient, error: recipientError } = await supabase
      .from('profiles')
      .select(
        'id, email, full_name, is_student, is_shadow, invite_email, is_development, is_active, deleted_at, locale'
      )
      .eq('id', recipientUserId)
      .single();

    if (recipientError || !recipient) {
      logError(
        'Recipient not found',
        recipientError instanceof Error ? recipientError : new Error('Recipient not found'),
        { profile_id: recipientUserId, notification_type: type }
      );
      return {
        success: false,
        error: 'Recipient not found',
      };
    }

    // Asked here and not only by the producers: the account may have been
    // closed after this notification was queued.
    const withheld = withheldReason(recipient);
    if (withheld) {
      logNotificationSkipped(recipientUserId, type, withheld, {
        entity_type: entityType,
        entity_id: entityId,
      });
      return { success: true, skipped: true, isWithheld: true };
    }

    // profiles.email is nullable — the old hand-written types wrongly declared
    // it NOT NULL, so a null address flowed straight into the mailer. A
    // recipient with no address cannot receive an email notification.
    const recipientEmail = recipient.is_shadow
      ? (recipient.invite_email ?? recipient.email)
      : recipient.email;

    if (!recipientEmail) {
      logError('Recipient has no email address', new Error('Recipient has no email address'), {
        profile_id: recipientUserId,
        notification_type: type,
      });
      return {
        success: false,
        error: 'Recipient has no email address',
        errorCode: 'no_email_address',
      };
    }

    // Narrowed copy so the non-null address survives the awaits below.
    const recipientWithEmail = { ...recipient, email: recipientEmail };
    // A sender that writes the content in one language (the Polish post-lesson
    // summary) pins the chrome to it with templateData.locale.
    const pinnedLocale = typeof templateData.locale === 'string' ? templateData.locale : null;
    const locale = isAppLocale(pinnedLocale)
      ? pinnedLocale
      : isAppLocale(recipient.locale)
        ? recipient.locale
        : DEFAULT_LOCALE;

    // 2. Check user preferences
    const preferenceEnabled = await checkUserPreference(recipientUserId, type).catch(() => null);

    if (preferenceEnabled === null) {
      return {
        success: false,
        error: PREFERENCE_UNREADABLE,
        errorCode: 'preference_unreadable',
      };
    }

    if (!preferenceEnabled) {
      // Log as skipped
      const { data: logEntry } = await supabase
        .from('notification_log')
        .insert({
          notification_type: type,
          recipient_profile_id: recipientUserId,
          recipient_email: recipientEmail,
          status: 'skipped',
          subject: getNotificationSubject(type, templateData, locale),
          template_data: templateData as unknown as Json,
          entity_type: entityType,
          entity_id: entityId,
        })
        .select('id')
        .single();

      logNotificationSkipped(recipientUserId, type, 'User preference disabled', {
        notification_id: logEntry?.id,
        recipient_email: recipientEmail,
        entity_type: entityType,
        entity_id: entityId,
      });

      return {
        success: true,
        skipped: true,
        logId: logEntry?.id,
      };
    }

    // 3. Get delivery channel (email, in-app, or both)
    let deliveryChannel = await getDeliveryChannel(recipientUserId, type);

    // Student email kill switch: force in-app only for students when emails
    // disabled. A parent's copy of a student's notification counts as student
    // mail — the switch gates the whole student side, not just one address.
    if (
      isStudentSideMail(type, {
        isStudent: recipient.is_student,
        isGuardianCopy: params.isGuardianCopy,
      }) &&
      !isStudentEmailEnabled(type, templateData)
    ) {
      if (deliveryChannel === 'email' || deliveryChannel === 'both') {
        const originalChannel = deliveryChannel;
        deliveryChannel = 'in_app';
        logNotificationSkipped(
          recipientUserId,
          type,
          'Student emails disabled (STUDENT_EMAILS_ENABLED / STUDENT_EMAIL_TYPES)',
          {
            recipient_email: recipientEmail,
            entity_type: entityType,
            entity_id: entityId,
            original_channel: originalChannel,
          }
        );
      }
    }

    // The lessons triggers have already put it into the inbox: the pipeline only mails it.
    if (LESSON_CHANGE_TYPES.has(type)) {
      if (deliveryChannel === 'in_app') return { success: true, skipped: true };
      deliveryChannel = 'email';
    }

    const results: { email: boolean | null; inApp: boolean | null } = {
      email: null,
      inApp: null,
    };

    // 4. Send via in-app if enabled (or demanded by the caller)
    if (deliveryChannel === 'in_app' || deliveryChannel === 'both' || alwaysInApp) {
      const inAppContent = params.isGuardianCopy
        ? guardianInAppContent(type, templateData)
        : generateInAppContent(type, templateData);
      const inAppNotification = await createInAppNotification({
        type,
        recipientUserId,
        ...inAppContent,
        entityType,
        entityId: entityId || '',
        priority: getPriorityForType(type),
        preferActionUrl: params.isGuardianCopy,
      });
      results.inApp = !!inAppNotification;
    }

    // 5. Send via email if enabled (skip email logic if in-app only)
    if (deliveryChannel === 'email' || deliveryChannel === 'both') {
      // Continue with existing email logic below...

      // 5.1. Generate email content
      const subject = getNotificationSubject(type, templateData, locale);
      const htmlContent = await getNotificationHtml(type, templateData, recipientWithEmail, locale);

      // 5.2. Create log entry (pending)
      const { data: logEntry, error: logEntryError } = await supabase
        .from('notification_log')
        .insert({
          notification_type: type,
          recipient_profile_id: recipientUserId,
          recipient_email: recipientEmail,
          status: 'pending',
          subject,
          template_data: templateData as unknown as Json,
          entity_type: entityType,
          entity_id: entityId,
        })
        .select('id')
        .single();

      if (logEntryError || !logEntry) {
        logError(
          'Failed to create log entry',
          logEntryError instanceof Error ? logEntryError : new Error('Failed to create log entry'),
          {
            profile_id: recipientUserId,
            notification_type: type,
            entity_type: entityType,
            entity_id: entityId,
          }
        );
        return {
          success: results.inApp === true,
          error: 'Failed to create email log entry',
        };
      }

      // 5.3. Check rate limits
      const userRateLimit = await checkRateLimit(recipientUserId);
      if (!userRateLimit.allowed) {
        await supabase
          .from('notification_log')
          .update({
            status: 'failed',
            error_message: `User rate limited. Retry after ${userRateLimit.retryAfter}s`,
          })
          .eq('id', logEntry.id);
        return {
          success: results.inApp === true,
          error: `User rate limited. Retry after ${userRateLimit.retryAfter}s`,
          logId: logEntry.id,
        };
      }
      const systemRateLimit = await checkSystemRateLimit();
      if (!systemRateLimit.allowed) {
        await supabase
          .from('notification_log')
          .update({ status: 'failed', error_message: 'System rate limit reached' })
          .eq('id', logEntry.id);
        return {
          success: results.inApp === true,
          error: 'System rate limit reached',
          logId: logEntry.id,
        };
      }

      // 5.4. Check SMTP configuration
      if (!isSmtpConfigured()) {
        await supabase
          .from('notification_log')
          .update({
            status: 'failed',
            error_message: 'SMTP not configured',
          })
          .eq('id', logEntry.id);
        return {
          success: results.inApp === true,
          error: 'SMTP not configured',
          logId: logEntry.id,
        };
      }

      // 5.4b. Deliverable-email chokepoint (ADR-0002 §3, spec 06 §6.2).
      // Shadow profiles with no invite_email (or placeholder addresses) are
      // skipped — never bounced to shadow_*@placeholder.com.
      // Demo/development accounts get no mail either (rule 29).
      const deliverableProfile = {
        is_shadow: recipient.is_shadow ?? false,
        email: recipient.email,
        invite_email: recipient.invite_email ?? null,
        is_development: recipient.is_development,
        is_active: recipient.is_active,
        deleted_at: recipient.deleted_at,
      };
      const deliverableEmail = getDeliverableEmail(deliverableProfile);

      if (!deliverableEmail) {
        const reason = undeliverableReason(deliverableProfile) ?? 'skipped: no deliverable email';
        await supabase
          .from('notification_log')
          .update({ status: 'skipped', error_message: reason })
          .eq('id', logEntry.id);

        logNotificationSkipped(recipientUserId, type, reason, {
          notification_id: logEntry.id,
          entity_type: entityType,
          entity_id: entityId,
        });

        return {
          success: results.inApp === true,
          skipped: true,
          logId: logEntry.id,
        };
      }

      // 5.5. Send email
      try {
        await transporter.sendMail({
          from: MAIL_FROM,
          replyTo: MAIL_REPLY_TO,
          to: deliverableEmail,
          subject,
          html: htmlContent,
          headers: unsubscribeHeaders(recipientUserId, type, locale),
        });

        // Update log entry to sent
        await supabase
          .from('notification_log')
          .update({
            status: 'sent',
            sent_at: new Date().toISOString(),
          })
          .eq('id', logEntry.id);

        logNotificationSent(logEntry.id, recipientUserId, type, recipientEmail, {
          entity_type: entityType,
          entity_id: entityId,
          subject,
        });

        results.email = true;
      } catch (emailError: unknown) {
        // Update log entry to failed
        const errorMessage = emailError instanceof Error ? emailError.message : 'Unknown error';

        await supabase
          .from('notification_log')
          .update({
            status: 'failed',
            error_message: errorMessage,
          })
          .eq('id', logEntry.id);

        logNotificationFailed(
          logEntry.id,
          emailError instanceof Error ? emailError : new Error(errorMessage),
          recipientUserId,
          type,
          {
            entity_type: entityType,
            entity_id: entityId,
            recipient_email: recipientEmail,
          }
        );

        results.email = false;
      }
    }

    // 6. Return combined result
    const overallSuccess = results.email === true || results.inApp === true;
    return {
      success: overallSuccess,
      logId: undefined,
    };
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    logError('sendNotification error', error instanceof Error ? error : new Error(errorMessage), {
      profile_id: recipientUserId,
      notification_type: type,
      entity_type: entityType,
      entity_id: entityId,
    });
    return {
      success: false,
      error: errorMessage,
    };
  }
}

/** Queue a notification for future delivery (moved to its own module 2026-12-07). */
export { queueNotification } from '@/lib/notifications/queue-notification';

/**
 * Cancel pending queued notifications for a specific entity, optionally of one
 * type and for one recipient only
 */
export async function cancelPendingQueueEntries(
  entityType: string,
  entityId: string,
  notificationType?: NotificationType,
  recipientProfileId?: string
): Promise<void> {
  try {
    const supabase = createAdminClient();

    let query = supabase
      .from('notification_queue')
      .update({ status: 'cancelled' })
      .eq('entity_type', entityType)
      .eq('entity_id', entityId)
      .eq('status', 'pending');

    if (notificationType) {
      query = query.eq('notification_type', notificationType);
    }
    if (recipientProfileId) {
      query = query.eq('recipient_profile_id', recipientProfileId);
    }

    const { error } = await query;

    if (error) {
      logError(
        'Failed to cancel pending queue entries',
        error instanceof Error ? error : new Error('Failed to cancel queue entries'),
        { entity_type: entityType, entity_id: entityId, notification_type: notificationType }
      );
    }
  } catch (error) {
    logError(
      'cancelPendingQueueEntries error',
      error instanceof Error ? error : new Error('Unknown error'),
      { entity_type: entityType, entity_id: entityId, notification_type: notificationType }
    );
  }
}

/**
 * For a caller that writes the in-app row itself: the person's account is open
 * and they have not switched this type off. Unknown profile → false.
 */
export async function acceptsNotification(
  profileId: string,
  notificationType: NotificationType
): Promise<boolean> {
  const { data, error } = await createAdminClient()
    .from('profiles')
    .select('is_active, deleted_at')
    .eq('id', profileId)
    .maybeSingle();
  if (error) logError('acceptsNotification: profile lookup failed', new Error(error.message));
  if (!data || withheldReason(data)) return false;
  // Unreadable (logged there) counts as "on" here, unlike in sendNotification: these
  // notices have no queue to try again, and an unwanted inbox row costs less than a lost one.
  return checkUserPreference(profileId, notificationType).catch(() => true);
}

const PREFERENCE_UNREADABLE = 'Notification preference could not be read';

/**
 * Check if user has enabled a specific notification type. No row means enabled.
 *
 * @throws when the preference cannot be read: "not switched off" and "could not
 * look" must not end the same way. The caller leaves the attempt for later.
 */
export async function checkUserPreference(
  userId: string,
  notificationType: NotificationType
): Promise<boolean> {
  try {
    const supabase = createAdminClient();

    const { data, error } = await supabase
      .from('notification_preferences')
      .select('enabled')
      .eq('profile_id', userId)
      .eq('notification_type', notificationType)
      .maybeSingle();

    if (error) throw new Error(`preference lookup failed (${error.code})`);

    return data?.enabled ?? true;
  } catch (error) {
    logError(
      'checkUserPreference error',
      error instanceof Error ? error : new Error('Unknown error'),
      { profile_id: userId, notification_type: notificationType }
    );
    throw new Error(PREFERENCE_UNREADABLE);
  }
}
