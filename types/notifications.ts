/**
 * Notification System Types
 *
 * Type definitions for the email notification system including
 * notification types, statuses, preferences, logs, and queue items.
 */

import type { AppLocale } from '@/i18n/locales';

// ============================================================================
// ENUMS (matching database enums)
// ============================================================================

export type NotificationType =
  // Lesson notifications
  | 'lesson_reminder_24h'
  | 'lesson_recap'
  | 'lesson_cancelled'
  | 'lesson_rescheduled'
  // Assignment notifications
  | 'assignment_created'
  | 'assignment_due_reminder'
  | 'assignment_overdue_alert'
  | 'assignment_completed'
  // Achievement notifications
  | 'song_mastery_achievement'
  | 'milestone_reached'
  // Student lifecycle
  | 'student_welcome'
  | 'trial_ending_reminder'
  | 'student_joined'
  // To the teacher, in-app only: a Cal.com booking made a card like one they have
  | 'possible_duplicate_student'
  // Theory questions (in-app only)
  | 'theory_question_asked'
  | 'theory_question_answered'
  // Song requests (in-app only)
  | 'song_request_submitted'
  // Billing: the first two go to the payer, then the teacher, then the student
  | 'payment_requested'
  | 'payment_reminder'
  | 'payment_received'
  | 'credits_low'
  | 'package_expiring'
  // Digest notifications
  | 'teacher_daily_summary'
  | 'weekly_progress_digest'
  // System notifications
  | 'calendar_conflict_alert'
  | 'webhook_expiration_notice'
  | 'admin_error_alert';

export type NotificationStatus =
  | 'pending' // Queued, not yet sent
  | 'sent' // Successfully delivered
  | 'failed' // Delivery failed, will retry
  | 'bounced' // Email bounced, user email invalid
  | 'skipped' // Skipped due to user preference
  | 'cancelled'; // Cancelled before sending

// ============================================================================
// CATEGORY GROUPINGS
// ============================================================================

export const NOTIFICATION_CATEGORIES = {
  lessons: [
    'lesson_reminder_24h',
    'lesson_recap',
    'lesson_cancelled',
    'lesson_rescheduled',
  ] as const,
  assignments: [
    'assignment_created',
    'assignment_due_reminder',
    'assignment_overdue_alert',
    'assignment_completed',
  ] as const,
  achievements: ['song_mastery_achievement', 'milestone_reached'] as const,
  lifecycle: [
    'student_welcome',
    'trial_ending_reminder',
    'student_joined',
    'possible_duplicate_student',
    'theory_question_asked',
    'theory_question_answered',
    'song_request_submitted',
    'payment_requested',
    'payment_reminder',
    'payment_received',
    'credits_low',
    'package_expiring',
  ] as const,
  digests: ['teacher_daily_summary', 'weekly_progress_digest'] as const,
  system: ['calendar_conflict_alert', 'webhook_expiration_notice', 'admin_error_alert'] as const,
} as const;

export type NotificationCategory = keyof typeof NOTIFICATION_CATEGORIES;

// ============================================================================
// DATABASE TABLE TYPES
// ============================================================================

export type NotificationDeliveryChannel = 'email' | 'in_app' | 'both';

export interface NotificationPreference {
  id: string;
  profile_id: string;
  notification_type: NotificationType;
  enabled: boolean;
  created_at: string;
  updated_at: string;
}

export interface NotificationLog {
  id: string;
  notification_type: NotificationType;
  recipient_profile_id: string;
  recipient_email: string;
  status: NotificationStatus;
  subject: string;
  template_data: Record<string, unknown> | null;
  sent_at: string | null;
  error_message: string | null;
  retry_count: number;
  max_retries: number;
  entity_type: string | null;
  entity_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface NotificationQueue {
  id: string;
  notification_type: NotificationType;
  recipient_profile_id: string;
  template_data: Record<string, unknown>;
  scheduled_for: string;
  processed_at: string | null;
  status: NotificationStatus;
  priority: number;
  entity_type: string | null;
  entity_id: string | null;
  created_at: string;
  updated_at: string;
}

// ============================================================================
// SERVICE INPUT/OUTPUT TYPES
// ============================================================================

export interface SendNotificationParams {
  type: NotificationType;
  recipientUserId: string;
  templateData: Record<string, unknown>;
  entityType?: string;
  entityId?: string;
  priority?: number;
  /**
   * Write the in-app inbox row even when the recipient's channel for this type
   * is email-only. For events the recipient must be able to find in the app
   * (a student finishing an assignment); email still follows the preference.
   */
  alwaysInApp?: boolean;
  /**
   * This send is a parent's copy of a student's notification
   * (`lib/services/notification-guardian.ts`). It follows the student e-mail
   * kill switch like the student's own, and is never copied again.
   */
  isGuardianCopy?: boolean;
}

export interface QueueNotificationParams extends SendNotificationParams {
  scheduledFor?: Date;
}

export interface NotificationResult {
  success: boolean;
  logId?: string;
  error?: string;
  /** Machine-readable reason for a failure the caller may need to branch on. */
  errorCode?: 'no_email_address' | 'preference_unreadable';
  skipped?: boolean;
  /** The person gets nothing, by mail or in the app: a deactivated or deleted account. */
  isWithheld?: boolean;
  /** The parent's copy went to the queue for a later attempt: they have not been told yet. */
  isParentCopyQueued?: boolean;
}

// ============================================================================
// TEMPLATE DATA TYPES
// ============================================================================

export interface LessonReminderData {
  studentName: string;
  teacherName: string;
  lessonDate: string;
  lessonTime: string;
  lessonTitle?: string;
  lessonNotes?: string;
}

export interface LessonRecapData {
  studentName: string;
  teacherName: string;
  lessonDate: string;
  lessonTitle: string;
  songsWorkedOn: Array<{
    title: string;
    artist: string;
    status: string;
  }>;
  notes: string;
  nextLessonDate?: string;
}

export interface LessonCancellationData {
  studentName: string;
  teacherName: string;
  lessonDate: string;
  lessonTime: string;
  reason?: string;
  rescheduleLink?: string;
  /** Language of the mail; English when absent. */
  locale?: AppLocale;
  /** Set when the email goes to a parent: the child the lesson is for. */
  guardianFor?: string;
}

export interface LessonRescheduledData {
  studentName: string;
  teacherName: string;
  oldDate: string;
  oldTime: string;
  newDate: string;
  newTime: string;
  /** Language of the mail; English when absent. */
  locale?: AppLocale;
  /** Set when the email goes to a parent: the child the lesson is for. */
  guardianFor?: string;
}

export interface AssignmentDueReminderData {
  studentName: string;
  assignmentTitle: string;
  dueDate: string;
  assignmentDescription?: string;
  assignmentLink: string;
}

export interface AssignmentOverdueAlertData {
  studentName: string;
  assignmentTitle: string;
  dueDate: string;
  daysOverdue: number;
  assignmentLink: string;
}

export interface SongMasteryAchievementData {
  studentName: string;
  songTitle: string;
  songArtist: string;
  masteredDate: string;
  totalSongsMastered: number;
}

export interface StudentWelcomeData {
  studentName: string;
  /** Omitted (or a stale placeholder from an old queue row) → the email names no teacher. */
  teacherName?: string;
  firstLessonDate?: string;
  locale?: AppLocale;
}

export interface TeacherDailySummaryData {
  teacherName: string;
  date: string;
  upcomingLessons: Array<{
    studentName: string;
    time: string;
    title: string;
  }>;
  completedLessons: number;
  pendingAssignments: number;
  recentAchievements: Array<{
    studentName: string;
    achievement: string;
  }>;
}

export interface WeeklyProgressDigestData {
  recipientName: string;
  weekStart: string;
  weekEnd: string;
  lessonsCompleted: number;
  songsMastered: number;
  practiceTime: number;
  highlights: string[];
  upcomingLessons: Array<{
    date: string;
    title: string;
  }>;
}

// Union type of all template data types
export type NotificationTemplateData =
  | LessonReminderData
  | LessonRecapData
  | LessonCancellationData
  | LessonRescheduledData
  | AssignmentDueReminderData
  | AssignmentOverdueAlertData
  | SongMasteryAchievementData
  | StudentWelcomeData
  | TeacherDailySummaryData
  | WeeklyProgressDigestData;

// ============================================================================
// ANALYTICS TYPES
// ============================================================================

export interface NotificationAnalytics {
  totalSent: number;
  successRate: number;
  failureRate: number;
  bounceRate: number;
  optOutRate: number;
  sentByType: Record<NotificationType, number>;
  sentByDay: Array<{
    date: string;
    count: number;
  }>;
}

// ============================================================================
// HELPER TYPES
// ============================================================================

export interface NotificationCategoryInfo {
  name: string;
  description: string;
  types: readonly NotificationType[];
}

export const NOTIFICATION_CATEGORY_INFO: Record<NotificationCategory, NotificationCategoryInfo> = {
  lessons: {
    name: 'Lessons',
    description: 'Notifications about scheduled, completed, and cancelled lessons',
    types: NOTIFICATION_CATEGORIES.lessons,
  },
  assignments: {
    name: 'Assignments',
    description: 'Updates about homework and practice assignments',
    types: NOTIFICATION_CATEGORIES.assignments,
  },
  achievements: {
    name: 'Achievements',
    description: 'Celebrate milestones and song mastery',
    types: NOTIFICATION_CATEGORIES.achievements,
  },
  lifecycle: {
    name: 'Account',
    description: 'Welcome messages and account updates',
    types: NOTIFICATION_CATEGORIES.lifecycle,
  },
  digests: {
    name: 'Digests',
    description: 'Daily and weekly summary emails',
    types: NOTIFICATION_CATEGORIES.digests,
  },
  system: {
    name: 'System',
    description: 'Important system alerts and warnings',
    types: NOTIFICATION_CATEGORIES.system,
  },
};

// ============================================================================
// NOTIFICATION TYPE METADATA
// ============================================================================

export interface NotificationTypeInfo {
  label: string;
  description: string;
  defaultEnabled: boolean;
  category: NotificationCategory;
}

export const NOTIFICATION_TYPE_INFO: Record<NotificationType, NotificationTypeInfo> = {
  lesson_reminder_24h: {
    label: 'Lesson Reminders',
    description: 'Get reminded the day before your scheduled lesson',
    defaultEnabled: true,
    category: 'lessons',
  },
  lesson_recap: {
    label: 'Lesson Recaps',
    description: 'Receive a summary after each completed lesson',
    defaultEnabled: true,
    category: 'lessons',
  },
  lesson_cancelled: {
    label: 'Lesson Cancellations',
    description: 'Get notified when a lesson is cancelled',
    defaultEnabled: true,
    category: 'lessons',
  },
  lesson_rescheduled: {
    label: 'Lesson Rescheduling',
    description: 'Get notified when a lesson time changes',
    defaultEnabled: true,
    category: 'lessons',
  },
  assignment_created: {
    label: 'New Assignments',
    description: 'Get notified when you receive a new assignment',
    defaultEnabled: true,
    category: 'assignments',
  },
  assignment_due_reminder: {
    label: 'Assignment Due Reminders',
    description: 'Reminder 2 days before assignment is due',
    defaultEnabled: true,
    category: 'assignments',
  },
  assignment_overdue_alert: {
    label: 'Overdue Assignment Alerts',
    description: 'Get notified when an assignment becomes overdue',
    defaultEnabled: true,
    category: 'assignments',
  },
  assignment_completed: {
    label: 'Assignment Completions',
    description: 'Confirmation when you complete an assignment',
    defaultEnabled: true,
    category: 'assignments',
  },
  song_mastery_achievement: {
    label: 'Song Mastery',
    description: 'Celebrate when you master a new song',
    defaultEnabled: true,
    category: 'achievements',
  },
  milestone_reached: {
    label: 'Milestones',
    description: 'Celebrate learning milestones and achievements',
    defaultEnabled: true,
    category: 'achievements',
  },
  student_welcome: {
    label: 'Welcome Email',
    description: 'Welcome message for new students',
    defaultEnabled: true,
    category: 'lifecycle',
  },
  trial_ending_reminder: {
    label: 'Trial Ending',
    description: 'Reminder when trial period is ending',
    defaultEnabled: true,
    category: 'lifecycle',
  },
  student_joined: {
    label: 'Student Joined',
    description: 'When an invited student sets their password and can sign in',
    defaultEnabled: true,
    category: 'lifecycle',
  },
  possible_duplicate_student: {
    label: 'Possible Duplicate Student',
    description: 'In the app, when a Cal.com booking adds a student who looks like one you have',
    defaultEnabled: true,
    category: 'lifecycle',
  },
  theory_question_asked: {
    label: 'Theory Question',
    description: 'In the app, when a student asks a question under a theory chapter',
    defaultEnabled: true,
    category: 'lifecycle',
  },
  theory_question_answered: {
    label: 'Theory Answer',
    description: 'In the app, when your teacher answers your question under a theory chapter',
    defaultEnabled: true,
    category: 'lifecycle',
  },
  song_request_submitted: {
    label: 'Song Request',
    description: 'In the app, when your student asks for a song',
    defaultEnabled: true,
    category: 'lifecycle',
  },
  payment_requested: {
    label: 'Payment Due',
    description: 'What to pay, by when and how, after a package is sold',
    defaultEnabled: true,
    category: 'lifecycle',
  },
  payment_reminder: {
    label: 'Payment Overdue',
    description: 'One reminder after the payment date has passed',
    defaultEnabled: true,
    category: 'lifecycle',
  },
  payment_received: {
    label: 'Payment Received',
    description: 'When a student pays through the link on the invoice',
    defaultEnabled: true,
    category: 'lifecycle',
  },
  credits_low: {
    label: 'Lessons Running Out',
    description: 'When the paid package has one lesson left or none',
    defaultEnabled: true,
    category: 'lifecycle',
  },
  package_expiring: {
    label: 'Package Expiring',
    description:
      'Two weeks before a package expires and again three days before, if it has unused lessons',
    defaultEnabled: true,
    category: 'lifecycle',
  },
  teacher_daily_summary: {
    label: 'Daily Summary',
    description: 'Daily summary of lessons and student activity',
    defaultEnabled: false,
    category: 'digests',
  },
  weekly_progress_digest: {
    label: 'Weekly Progress',
    description: 'Weekly summary of your learning progress',
    defaultEnabled: false,
    category: 'digests',
  },
  calendar_conflict_alert: {
    label: 'Calendar Conflicts',
    description: 'Alert when there are scheduling conflicts',
    defaultEnabled: true,
    category: 'system',
  },
  webhook_expiration_notice: {
    label: 'Integration Expiring',
    description: 'Alert when calendar integration needs renewal',
    defaultEnabled: true,
    category: 'system',
  },
  admin_error_alert: {
    label: 'System Errors',
    description: 'Critical system error notifications (admin only)',
    defaultEnabled: true,
    category: 'system',
  },
};

/** Roles a notification type can be meant for (a user may hold several). */
export type NotificationAudience = 'admin' | 'teacher' | 'student';

/**
 * Types shown only to some roles on the preferences page (design v2, 4a/4b).
 * A type missing here is for everybody. Display only: sending is unchanged.
 */
export const NOTIFICATION_TYPE_AUDIENCE: Partial<
  Record<NotificationType, readonly NotificationAudience[]>
> = {
  teacher_daily_summary: ['teacher', 'admin'],
  student_joined: ['teacher', 'admin'],
  possible_duplicate_student: ['teacher', 'admin'],
  theory_question_asked: ['teacher', 'admin'],
  theory_question_answered: ['student'],
  song_request_submitted: ['teacher', 'admin'],
  payment_received: ['admin'],
  calendar_conflict_alert: ['teacher', 'admin'],
  webhook_expiration_notice: ['teacher', 'admin'],
  admin_error_alert: ['admin'],
};
