/**
 * Notification Service Helpers
 *
 * Helper functions for delivery channel logic, subject/HTML generation.
 */

import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { logger } from '@/lib/logger';
import { DEFAULT_LOCALE, type AppLocale } from '@/i18n/locales';
import type { NotificationType } from '@/types/notifications';
import { oneLine } from '@/lib/email/templates/mail-text';
import { lessonCancelled, movedLessonTexts } from '@/lib/email/templates/lesson-change.i18n';

export type DeliveryChannel = 'email' | 'in_app' | 'both';

/**
 * Get delivery channel for a notification type.
 * Checks the user's stored preference; falls back to the default when no row
 * exists yet (a genuine query error is logged, not silently absorbed —
 * NOT-1: delivery guarantees ride on email at launch, so a swallowed error
 * here used to be indistinguishable from an intentional in-app-only choice).
 */
export async function getDeliveryChannel(
  userId: string,
  type: NotificationType
): Promise<DeliveryChannel> {
  const supabase = createAdminClient();

  // `delivery_channel` postdates the generated types (migration 038); double-cast
  // mirrors the same pattern used for system_logs until types catch up.
  // Call .from() directly on supabase, don't extract it as a standalone
  // reference first — that detaches the method from its `this` binding and
  // throws "Cannot read properties of undefined (reading 'rest')" at
  // runtime. Only the call expression's return type needs the cast.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any, no-restricted-syntax
  const { data, error } = (await (supabase.from as any)('notification_preferences')
    .select('delivery_channel')
    .eq('profile_id', userId)
    .eq('notification_type', type)
    .maybeSingle()) as {
    data: { delivery_channel: DeliveryChannel } | null;
    error: { message: string } | null;
  };

  if (error) {
    logger.error('[notification-helpers] Failed to load delivery_channel preference', {
      error: error.message,
      userId,
      type,
    });
    return getDefaultDeliveryChannel(type);
  }

  return (data?.delivery_channel as DeliveryChannel | undefined) ?? getDefaultDeliveryChannel(type);
}

/**
 * Default delivery channel when no preference row exists.
 *
 * Decided in grill 2026-07-18 (NOT-1): email-only for ALL notification types
 * at launch — delivery guarantees ride on the proven Gmail SMTP chain, and
 * the in-app bell still surfaces items on next login regardless. Revisit
 * `both` for reminder types after observing real student login frequency.
 */
export function getDefaultDeliveryChannel(_type: NotificationType): DeliveryChannel {
  return 'email';
}

/**
 * Get notification subject based on type, template data, and locale.
 * Only the pilot types (lesson_reminder_24h, lesson_recap, assignment_due_reminder)
 * have Polish subjects so far — everything else stays English until ported.
 * See lib/email/templates/i18n.ts.
 */
export function getNotificationSubject(
  type: NotificationType,
  templateData: Record<string, unknown>,
  locale: AppLocale = DEFAULT_LOCALE
): string {
  const subjectMap: Record<NotificationType, (data: Record<string, unknown>) => string> = {
    lesson_reminder_24h: () =>
      locale === 'pl' ? 'Przypomnienie o nadchodzącej lekcji' : 'Upcoming Lesson Reminder',
    lesson_recap: (data) =>
      locale === 'pl'
        ? `Podsumowanie lekcji: ${data.lessonTitle || 'Twoja ostatnia lekcja'}`
        : `Lesson Recap: ${data.lessonTitle || 'Your Recent Lesson'}`,
    lesson_cancelled: () => lessonCancelled[locale].subject,
    lesson_rescheduled: (data) => movedLessonTexts(data)[locale].subject,
    assignment_created: (data) =>
      locale === 'pl'
        ? `Nowe zadanie: ${data.assignmentTitle}`
        : `New Assignment: ${data.assignmentTitle}`,
    assignment_due_reminder: (data) =>
      locale === 'pl'
        ? `Zadanie wkrótce mija termin: ${data.assignmentTitle}`
        : `Assignment Due Soon: ${data.assignmentTitle}`,
    assignment_overdue_alert: (data) => `Overdue Assignment: ${data.assignmentTitle}`,
    assignment_completed: (data) =>
      locale === 'pl'
        ? `Zadanie wykonane: ${data.assignmentTitle}`
        : `Assignment Completed: ${data.assignmentTitle}`,
    song_mastery_achievement: (data) => `Congratulations! You Mastered "${data.songTitle}"`,
    milestone_reached: (data) => `Milestone Reached: ${data.milestone}`,
    student_welcome: () => (locale === 'pl' ? 'Witaj w Strummy!' : 'Welcome to Strummy!'),
    trial_ending_reminder: () => 'Your Trial Period is Ending Soon',
    student_joined: (data) =>
      locale === 'pl'
        ? `${data.studentName || 'Uczeń'} dołączył do Strummy`
        : `${data.studentName || 'Your student'} joined Strummy`,
    // In-app only: these subjects are never mailed, the map just has to be complete.
    possible_duplicate_student: () => 'Possible Duplicate Student',
    theory_question_asked: () => 'New Question',
    theory_question_answered: () => 'Question Answered',
    song_request_submitted: () => 'New Song Request',
    payment_requested: (data) =>
      locale === 'pl' ? `Do zapłaty: ${data.itemName}` : `Payment due: ${data.itemName}`,
    payment_reminder: (data) =>
      locale === 'pl' ? `Minął termin płatności: ${data.itemName}` : `Overdue: ${data.itemName}`,
    payment_received: (data) =>
      locale === 'pl'
        ? `Wpłata: ${data.studentName}, ${data.amount}`
        : `Payment received: ${data.studentName}, ${data.amount}`,
    credits_low: () =>
      locale === 'pl' ? 'Kończą się opłacone lekcje' : 'Your paid lessons are running out',
    package_expiring: (data) =>
      locale === 'pl'
        ? `Karnet ważny do ${data.lastDay}: ${data.itemName}`
        : `Valid until ${data.lastDay}: ${data.itemName}`,
    teacher_daily_summary: (data) => `Daily Summary - ${data.date}`,
    weekly_progress_digest: () => 'Your Weekly Progress Report',
    calendar_conflict_alert: () => 'Calendar Conflict Detected',
    webhook_expiration_notice: () => 'Calendar Integration Expiring',
    admin_error_alert: (data) => `System Error: ${data.errorType}`,
  };

  const subjectGenerator = subjectMap[type];
  return oneLine(subjectGenerator ? subjectGenerator(templateData) : 'Notification from Strummy');
}

/**
 * Get notification HTML content using dedicated email templates.
 */
export async function getNotificationHtml(
  type: NotificationType,
  templateData: Record<string, unknown>,
  recipient: { id: string; full_name: string | null; email: string },
  locale: AppLocale = DEFAULT_LOCALE
): Promise<string> {
  const { renderNotificationHtml } = await import('@/lib/email/render-notification');
  return renderNotificationHtml(type, templateData, recipient, locale);
}
