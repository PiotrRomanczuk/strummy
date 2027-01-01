/**
 * In-App Notification Content Generator
 *
 * Generates notification content (title, body, icon, variant, action) for in-app notifications.
 */

import type { NotificationType } from '@/types/notifications';

export type InAppContent = {
  title: string;
  body: string;
  icon?: string;
  variant?: 'default' | 'success' | 'warning' | 'error' | 'info';
  actionUrl?: string;
  actionLabel?: string;
};

/**
 * Map a polymorphic entity reference to its detail-page URL, when one exists.
 *
 * Used to deep-link notifications straight to the record they're about
 * (e.g. the specific lesson) instead of the generic list page. Returns null
 * for entity types that have no dedicated detail route.
 */
export function entityDetailUrl(
  entityType: string | undefined | null,
  entityId: string | undefined | null
): string | null {
  if (!entityType || !entityId) return null;
  switch (entityType) {
    case 'lesson':
      return `/dashboard/lessons/${entityId}`;
    case 'song':
      return `/dashboard/songs/${entityId}`;
    case 'assignment':
      return `/dashboard/assignments/${entityId}`;
    case 'student':
    case 'profile':
    case 'user':
      return `/dashboard/users/${entityId}`;
    default:
      return null;
  }
}

/**
 * When the lesson is, in full. Never "tomorrow": the notice is also read on the day
 * itself, and after a missed run it is written on that day.
 */
export function lessonMoment(
  d: Record<string, unknown>,
  whenUnknown = 'your scheduled time'
): string {
  return d.lessonDate && d.lessonTime
    ? `on ${d.lessonDate} at ${d.lessonTime}`
    : `at ${d.lessonTime || whenUnknown}`;
}

/** The payer's billing page; a parent's opens on the child the sale is for. */
const billingUrl = (d: Record<string, unknown>): string =>
  d.guardianFor && d.studentId ? `/dashboard/billing?child=${d.studentId}` : '/dashboard/billing';

/**
 * Generate in-app notification content from template data
 */
export function generateInAppContent(
  type: NotificationType,
  data: Record<string, unknown>
): InAppContent {
  const contentMap: Record<NotificationType, (d: Record<string, unknown>) => InAppContent> = {
    // Lesson notifications
    lesson_reminder_24h: (d) => ({
      title: 'Upcoming Lesson',
      body: `You have a lesson ${lessonMoment(d)}`,
      icon: '📅',
      variant: 'info' as const,
      actionUrl: '/dashboard/lessons',
      actionLabel: 'View Lesson',
    }),
    lesson_recap: (d) => ({
      title: d.summary ? 'Podsumowanie lekcji' : 'Lesson Recap',
      body: d.summary
        ? `Wiadomość od nauczyciela po lekcji${d.lessonDate ? ` z ${d.lessonDate}` : ''}`
        : `Recap from your lesson: ${d.lessonTitle || 'Guitar Lesson'}`,
      icon: '📝',
      variant: 'default' as const,
      actionUrl: d.lessonId ? `/dashboard/lessons/${d.lessonId}` : '/dashboard/lessons',
      actionLabel: 'View Details',
    }),
    lesson_cancelled: (d) => ({
      title: 'Lesson Cancelled',
      body: `Your lesson on ${d.lessonDate || 'your scheduled date'} has been cancelled`,
      icon: '❌',
      variant: 'warning' as const,
      actionUrl: '/dashboard/lessons',
      actionLabel: 'View Details',
    }),
    lesson_rescheduled: (d) => ({
      title: 'Lesson Rescheduled',
      body: `Your lesson has been moved to ${d.newDate || 'a new time'}`,
      icon: '🔄',
      variant: 'info' as const,
      actionUrl: '/dashboard/lessons',
      actionLabel: 'View New Time',
    }),

    // Assignment notifications
    assignment_created: (d) => ({
      title: 'New Assignment',
      body: `"${d.assignmentTitle || 'New assignment'}" due ${d.dueDate || 'soon'}`,
      icon: '📋',
      variant: 'info' as const,
      actionUrl: (d.assignmentLink as string) || '/dashboard/assignments',
      actionLabel: 'View Assignment',
    }),
    assignment_due_reminder: (d) => ({
      title: 'Assignment Due Soon',
      body: `"${d.assignmentTitle || 'Your assignment'}" is due ${d.dueDate || 'soon'}`,
      icon: '⏰',
      variant: 'warning' as const,
      actionUrl: (d.assignmentLink as string) || '/dashboard/assignments',
      actionLabel: 'View Assignment',
    }),
    assignment_overdue_alert: (d) => ({
      title: 'Assignment Overdue',
      body: `"${d.assignmentTitle || 'Your assignment'}" is overdue by ${d.daysOverdue || '0'} days`,
      icon: '⚠️',
      variant: 'error' as const,
      actionUrl: (d.assignmentLink as string) || '/dashboard/assignments',
      actionLabel: 'Complete Now',
    }),
    // Addressed to the TEACHER (sent when a student marks an assignment
    // completed); the email template for this type is teacher-facing too.
    assignment_completed: (d) => ({
      title: 'Assignment Completed',
      body: `${d.studentName || 'Your student'} completed "${d.assignmentTitle || 'an assignment'}"`,
      icon: '✅',
      variant: 'success' as const,
      actionUrl: (d.assignmentLink as string) || '/dashboard/assignments',
      actionLabel: 'View Assignment',
    }),

    // Achievement notifications
    song_mastery_achievement: (d) => ({
      title: 'Song Mastered!',
      body: `You mastered "${d.songTitle || 'a song'}" by ${d.songArtist || 'Unknown Artist'}! 🎉`,
      icon: '🎸',
      variant: 'success' as const,
      actionUrl: '/dashboard/songs',
      actionLabel: 'View Progress',
    }),
    milestone_reached: (d) => ({
      title: 'Milestone Reached!',
      body: `You reached: ${d.milestone || 'a milestone'}!`,
      icon: '🏆',
      variant: 'success' as const,
      actionUrl: '/dashboard',
      actionLabel: 'View Dashboard',
    }),

    // Lifecycle notifications
    student_welcome: (d) => ({
      title: 'Welcome!',
      body: `Welcome to Strummy, ${d.studentName || 'Student'}!`,
      icon: '👋',
      variant: 'info' as const,
      // Always in-app: queued rows from before 2026-12-03 carry an
      // example.com loginLink (app.base_url was never set on any stack).
      actionUrl: '/dashboard',
      actionLabel: 'Get Started',
    }),
    trial_ending_reminder: (d) => ({
      title: 'Trial Ending Soon',
      body: `Your trial period ends ${d.daysRemaining || 'soon'}`,
      icon: '⏳',
      variant: 'warning' as const,
      actionUrl: '/dashboard/settings/billing',
      actionLabel: 'Upgrade Now',
    }),

    student_joined: (d) => ({
      title: 'Student Joined',
      body: `${d.studentName || 'Your student'} set a password and can now sign in`,
      icon: '🎉',
      variant: 'success' as const,
      actionUrl: d.studentId ? `/dashboard/users/${d.studentId}` : '/dashboard/users',
      actionLabel: 'View Student',
    }),

    possible_duplicate_student: (d) => ({
      title: 'Possible Duplicate Student',
      body: `${d.studentName || 'A new student'} booked a lesson. You already have a student with the same ${d.sameBy === 'phone' ? 'phone number' : 'name'}: ${d.similarName || 'unnamed'}`,
      icon: '👥',
      variant: 'warning' as const,
      actionUrl: d.studentId ? `/dashboard/users/${d.studentId}` : '/dashboard/users',
      actionLabel: 'View Details',
    }),

    // Theory questions. The link goes to the place where the thread is shown.
    theory_question_asked: (d) => ({
      title: 'New Question',
      body: `${d.studentName || 'A student'} asked about "${d.lessonTitle || 'a chapter'}"`,
      icon: '❓',
      variant: 'info' as const,
      actionUrl: d.courseId ? `/dashboard/theory/${d.courseId}#questions` : '/dashboard/theory',
      actionLabel: 'Answer',
    }),
    theory_question_answered: (d) => ({
      title: 'Question Answered',
      body: `Your question about "${d.lessonTitle || 'a chapter'}" has an answer`,
      icon: '💬',
      variant: 'success' as const,
      actionUrl:
        d.courseId && d.lessonId
          ? `/dashboard/theory/${d.courseId}/${d.lessonId}#questions`
          : '/dashboard/theory',
      actionLabel: 'Read Answer',
    }),

    song_request_submitted: (d) => ({
      title: 'New Song Request',
      body: `${d.studentName || 'A student'} asked for "${d.songTitle || 'a song'}"`,
      icon: '🎵',
      variant: 'info' as const,
      actionUrl: '/dashboard/songs/requests',
      actionLabel: 'View Requests',
    }),

    // Billing. Amounts and dates come ready in the reader's language.
    payment_requested: (d) => ({
      title: 'Payment Due',
      body: `"${d.itemName || 'Lessons'}" for ${d.amount || '0'} is due ${d.dueDate || 'soon'}`,
      icon: '💳',
      variant: 'info' as const,
      actionUrl: billingUrl(d),
      actionLabel: 'View Payment',
    }),
    payment_reminder: (d) => ({
      title: 'Payment Overdue',
      body: `"${d.itemName || 'Lessons'}" for ${d.amount || '0'} was due ${d.dueDate || 'recently'}`,
      icon: '⏰',
      variant: 'warning' as const,
      actionUrl: billingUrl(d),
      actionLabel: 'View Payment',
    }),
    payment_received: (d) => ({
      title: 'Payment Received',
      body: `${d.studentName || 'A student'} paid ${d.amount || '0'} for "${d.itemName || 'Lessons'}"`,
      icon: '✅',
      variant: 'success' as const,
      actionUrl: '/dashboard/billing',
      actionLabel: 'View Payments',
    }),
    credits_low: (d) => ({
      title: 'Lessons Running Out',
      body: `Paid lessons left: ${d.lessonsLeft ?? 0}`,
      icon: '🎫',
      variant: 'info' as const,
      actionUrl: billingUrl(d),
      actionLabel: 'View Payments',
    }),
    package_expiring: (d) => ({
      title: 'Package Expiring',
      body: `"${d.itemName || 'Lessons'}" is valid until ${d.lastDay}. Lessons left: ${d.lessonsLeft ?? 0}`,
      icon: '⏳',
      variant: 'warning' as const,
      actionUrl: billingUrl(d),
      actionLabel: 'View Payments',
    }),

    // Digest notifications
    teacher_daily_summary: (d) => ({
      title: 'Daily Summary',
      body: `${d.completedLessons || 0} lessons completed today`,
      icon: '📊',
      variant: 'info' as const,
      actionUrl: '/dashboard',
      actionLabel: 'View Summary',
    }),
    weekly_progress_digest: (d) => ({
      title: 'Weekly Progress',
      body: `${d.lessonsCompleted || 0} lessons, ${d.songsMastered || 0} songs mastered this week`,
      icon: '📈',
      variant: 'info' as const,
      actionUrl: '/dashboard',
      actionLabel: 'View Progress',
    }),

    // System notifications
    calendar_conflict_alert: (d) => ({
      title: 'Calendar Conflict',
      body: `You have a scheduling conflict on ${d.conflictDate || 'your calendar'}`,
      icon: '⚠️',
      variant: 'warning' as const,
      actionUrl: '/dashboard/lessons',
      actionLabel: 'Resolve Conflict',
    }),
    webhook_expiration_notice: (d) => ({
      title: 'Integration Expiring',
      body: `Your ${d.integration || 'calendar integration'} expires ${d.expiresAt || 'soon'}`,
      icon: '🔗',
      variant: 'warning' as const,
      actionUrl: '/dashboard/settings/integrations',
      actionLabel: 'Renew Now',
    }),
    admin_error_alert: (d) => ({
      title: 'System Error',
      body: `Error: ${d.errorType || 'System error occurred'}`,
      icon: '🚨',
      variant: 'error' as const,
      actionUrl: '/dashboard/admin/logs',
      actionLabel: 'View Logs',
    }),
  };

  const generator = contentMap[type];
  if (generator) {
    return generator(data);
  }

  // Fallback for unknown types
  return {
    title: 'Notification',
    body: 'You have a new notification',
    icon: '🔔',
    variant: 'default',
    actionUrl: '/dashboard',
    actionLabel: 'View',
  };
}

/**
 * Get priority for notification type (1-10, higher = more important)
 */
export function getPriorityForType(type: NotificationType): number {
  const priorityMap: Record<NotificationType, number> = {
    // High priority (8-10)
    lesson_cancelled: 9,
    assignment_overdue_alert: 9,
    admin_error_alert: 10,
    calendar_conflict_alert: 8,

    // Medium-high priority (6-7)
    lesson_reminder_24h: 7,
    lesson_rescheduled: 7,
    student_welcome: 7,
    student_joined: 6,
    possible_duplicate_student: 6,
    theory_question_asked: 6,
    theory_question_answered: 6,
    song_request_submitted: 6,
    webhook_expiration_notice: 7,
    payment_requested: 7,
    payment_reminder: 7,
    payment_received: 6,
    credits_low: 6,
    package_expiring: 6,
    assignment_due_reminder: 6,
    song_mastery_achievement: 6,

    // Normal priority (4-5)
    lesson_recap: 5,
    assignment_created: 5,
    assignment_completed: 5,
    milestone_reached: 5,
    trial_ending_reminder: 5,

    // Low priority (1-3)
    teacher_daily_summary: 3,
    weekly_progress_digest: 3,
  };

  return priorityMap[type] || 5;
}
