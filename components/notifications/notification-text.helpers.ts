import type { NotificationType } from '@/types/notifications';

/**
 * Display-time translation of in-app notification text.
 *
 * `generateInAppContent` (lib/services/notification-in-app-content.ts) writes an
 * English title, body and action label into `in_app_notifications` when the row
 * is created, and the table keeps no structured fields beside them. So the list
 * recognises the rows that generator wrote — by `notification_type` plus its
 * exact English title — and re-renders them from the type and the values still
 * readable in the stored body. Anything else (rows with custom text, text that
 * is already Polish, a body that no longer matches its template) shows as stored.
 *
 * The stored rows are never rewritten.
 */

export type NotificationTextTranslator = (
  key: string,
  values?: Record<string, string | number>
) => string;

type BodyRule = {
  /** Message key under `content`, when it is not the notification type itself. */
  key?: string;
  /** The English title `generateInAppContent` wrote for this type. */
  title: string;
  /** The English body template, with one capture group per value. */
  pattern: RegExp;
  /** Message value names, one per capture group. A numeric group is passed as a number. */
  values: string[];
  /** A captured value that is the generator's own placeholder, not real data. */
  placeholder?: { value: string; at: number };
};

const BODY_RULES: Partial<Record<NotificationType, BodyRule | BodyRule[]>> = {
  lesson_reminder_24h: [
    {
      title: 'Upcoming Lesson',
      pattern: /^You have a lesson on (.+) at (.+)$/,
      values: ['date', 'time'],
    },
    {
      // The parent's copy (lib/services/notification-guardian.ts).
      key: 'lesson_reminder_24h_child', // gitleaks:allow
      title: 'Upcoming Lesson',
      pattern: /^(.+) has a lesson on (.+) at (.+)$/,
      values: ['child', 'date', 'time'],
    },
    {
      // Older rows, from before the notice named the day.
      key: 'lesson_reminder_24h_tomorrow', // gitleaks:allow
      title: 'Lesson Tomorrow',
      pattern: /^You have a lesson at (.+)$/,
      values: ['time'],
      placeholder: { value: 'your scheduled time', at: 0 },
    },
  ],
  lesson_recap: {
    title: 'Lesson Recap',
    pattern: /^Recap from your lesson: (.+)$/,
    values: ['lesson'],
  },
  lesson_cancelled: {
    title: 'Lesson Cancelled',
    pattern: /^Your lesson on (.+) has been cancelled$/,
    values: ['date'],
    placeholder: { value: 'your scheduled date', at: 0 },
  },
  lesson_rescheduled: {
    title: 'Lesson Rescheduled',
    pattern: /^Your lesson has been moved to (.+)$/,
    values: ['date'],
    placeholder: { value: 'a new time', at: 0 },
  },
  assignment_created: {
    title: 'New Assignment',
    pattern: /^"(.*)" due (.+)$/,
    values: ['assignment', 'due'],
    placeholder: { value: 'soon', at: 1 },
  },
  assignment_due_reminder: {
    title: 'Assignment Due Soon',
    pattern: /^"(.*)" is due (.+)$/,
    values: ['assignment', 'due'],
    placeholder: { value: 'soon', at: 1 },
  },
  assignment_overdue_alert: {
    title: 'Assignment Overdue',
    pattern: /^"(.*)" is overdue by (\d+) days$/,
    values: ['assignment', 'count'],
  },
  assignment_completed: {
    title: 'Assignment Completed',
    pattern: /^(.*) completed "(.*)"$/,
    values: ['student', 'assignment'],
  },
  song_mastery_achievement: {
    title: 'Song Mastered!',
    pattern: /^You mastered "(.*)" by (.*)! 🎉$/,
    values: ['song', 'artist'],
  },
  milestone_reached: {
    title: 'Milestone Reached!',
    pattern: /^You reached: (.*)!$/,
    values: ['milestone'],
  },
  student_welcome: {
    title: 'Welcome!',
    // Rows written before 2026-12-03 still say the old working title.
    pattern: /^Welcome to (?:Guitar CRM|Strummy), (.*)!$/,
    values: ['name'],
  },
  student_joined: {
    title: 'Student Joined',
    pattern: /^(.*) set a password and can now sign in$/,
    values: ['name'],
  },
  possible_duplicate_student: [
    {
      title: 'Possible Duplicate Student',
      pattern: /^(.*) booked a lesson\. You already have a student with the same name: (.*)$/,
      values: ['student', 'similar'],
    },
    {
      key: 'possible_duplicate_student_phone', // gitleaks:allow
      title: 'Possible Duplicate Student',
      pattern:
        /^(.*) booked a lesson\. You already have a student with the same phone number: (.*)$/,
      values: ['student', 'similar'],
    },
  ],
  theory_question_asked: {
    title: 'New Question',
    pattern: /^(.*) asked about "(.*)"$/,
    values: ['student', 'chapter'],
  },
  theory_question_answered: {
    title: 'Question Answered',
    pattern: /^Your question about "(.*)" has an answer$/,
    values: ['chapter'],
  },
  song_request_submitted: {
    title: 'New Song Request',
    pattern: /^(.*) asked for "(.*)"$/,
    values: ['student', 'song'],
  },
  payment_requested: {
    title: 'Payment Due',
    pattern: /^"(.*)" for (.+) is due (.+)$/,
    values: ['item', 'amount', 'date'],
    placeholder: { value: 'soon', at: 2 },
  },
  payment_reminder: {
    title: 'Payment Overdue',
    pattern: /^"(.*)" for (.+) was due (.+)$/,
    values: ['item', 'amount', 'date'],
    placeholder: { value: 'recently', at: 2 },
  },
  payment_received: {
    title: 'Payment Received',
    pattern: /^(.*) paid (.+) for "(.*)"$/,
    values: ['student', 'amount', 'item'],
  },
  credits_low: [
    {
      title: 'Lessons Running Out',
      pattern: /^Paid lessons left: (-?\d+)$/,
      values: ['count'],
    },
    {
      // The parent's copy (lib/services/notification-guardian.ts).
      key: 'credits_low_child', // gitleaks:allow
      title: 'Lessons Running Out',
      pattern: /^(.+): paid lessons left: (-?\d+)$/,
      values: ['child', 'count'],
    },
  ],
  package_expiring: [
    {
      title: 'Package Expiring',
      pattern: /^"(.*)" is valid until (.+)\. Lessons left: (\d+)$/,
      values: ['item', 'date', 'count'],
    },
    {
      key: 'package_expiring_child', // gitleaks:allow
      title: 'Package Expiring',
      pattern: /^(.+): "(.*)" is valid until (.+)\. Lessons left: (\d+)$/,
      values: ['child', 'item', 'date', 'count'],
    },
  ],
  trial_ending_reminder: {
    title: 'Trial Ending Soon',
    pattern: /^Your trial period ends (.*)$/,
    values: ['when'],
  },
  teacher_daily_summary: {
    title: 'Daily Summary',
    pattern: /^(\d+) lessons completed today$/,
    values: ['count'],
  },
  weekly_progress_digest: {
    title: 'Weekly Progress',
    pattern: /^(\d+) lessons, (\d+) songs mastered this week$/,
    values: ['lessons', 'songs'],
  },
  calendar_conflict_alert: {
    title: 'Calendar Conflict',
    pattern: /^You have a scheduling conflict on (.*)$/,
    values: ['date'],
  },
  webhook_expiration_notice: {
    title: 'Integration Expiring',
    pattern: /^Your (.*) expires (.*)$/,
    values: ['integration', 'when'],
  },
  admin_error_alert: {
    title: 'System Error',
    pattern: /^Error: (.*)$/,
    values: ['error'],
  },
};

/** English action label → message key under `content.actions`. */
const ACTION_LABEL_KEYS: Record<string, string> = {
  'View Lesson': 'viewLesson',
  'View Details': 'viewDetails',
  'View New Time': 'viewNewTime',
  'View Assignment': 'viewAssignment',
  'Complete Now': 'completeNow',
  'View Progress': 'viewProgress',
  'View Dashboard': 'viewDashboard',
  'Get Started': 'getStarted',
  'Upgrade Now': 'upgradeNow',
  'View Summary': 'viewSummary',
  'Resolve Conflict': 'resolveConflict',
  'Renew Now': 'renewNow',
  'View Logs': 'viewLogs',
  'View Student': 'viewStudent',
  'View Requests': 'viewRequests',
  Answer: 'answerQuestion',
  'Read Answer': 'readAnswer',
  'View Payment': 'viewPayment',
  'View Payments': 'viewPayments',
};

export type NotificationTextSource = {
  notification_type: string;
  title: string;
  body: string | null;
  action_label: string | null;
};

export type NotificationText = {
  title: string;
  body: string | null;
  actionLabel: string | null;
};

/** Values the messages use in a plural; everything else stays text. */
const COUNT_VALUES = new Set(['count', 'lessons', 'songs']);

/** The body in the active language; one that matches no template comes back as stored. */
function translateBody(
  type: NotificationType,
  rules: BodyRule[],
  body: string,
  t: NotificationTextTranslator
): string {
  for (const rule of rules) {
    const captured = rule.pattern.exec(body)?.slice(1);
    if (!captured) continue;
    const values: Record<string, string | number> = {};
    rule.values.forEach((name, index) => {
      values[name] = COUNT_VALUES.has(name) ? Number(captured[index]) : captured[index];
    });
    const isPlaceholder =
      rule.placeholder && captured[rule.placeholder.at] === rule.placeholder.value;
    return t(`content.${rule.key ?? type}.${isPlaceholder ? 'bodyNoValue' : 'body'}`, values);
  }
  return body;
}

/**
 * The title, body and action label to show for a stored notification, in the
 * active language. Unknown types and non-template text come back unchanged.
 */
export function localizeNotification(
  n: NotificationTextSource,
  t: NotificationTextTranslator
): NotificationText {
  const type = n.notification_type as NotificationType;
  const rules = [BODY_RULES[type] ?? []].flat();
  const titleRule = rules.find((rule) => rule.title === n.title);
  const actionKey = n.action_label ? ACTION_LABEL_KEYS[n.action_label] : undefined;

  return {
    title: titleRule ? t(`content.${titleRule.key ?? type}.title`) : n.title,
    body: n.body && translateBody(type, rules, n.body, t),
    actionLabel: actionKey ? t(`content.actions.${actionKey}`) : n.action_label,
  };
}
