import type { EmailFieldValues, EmailType } from '../EmailDraftGenerator.Fields';

/** What the model cannot make up: the message is not generated without it. */
export function missingEmailField(
  type: EmailType,
  fields: EmailFieldValues
): 'emailAmountRequired' | 'emailAchievementRequired' | null {
  if (type === 'payment_reminder' && !fields.amount.trim()) return 'emailAmountRequired';
  if (type === 'milestone_celebration' && !fields.achievement.trim()) {
    return 'emailAchievementRequired';
  }
  return null;
}

/** The input of the e-mail agent for one kind of message, in the language of the screen. */
export function emailDetails(type: EmailType, fields: EmailFieldValues, locale: string) {
  const language = locale === 'pl' ? 'Polish' : 'English';
  const byType = {
    lesson_reminder: {
      lesson_date: fields.lessonDate,
      lesson_time: fields.lessonTime,
      practice_songs: fields.practiceSongs,
    },
    progress_report: { practice_songs: fields.practiceSongs },
    payment_reminder: {
      amount: fields.amount.trim(),
      due_date: new Date().toLocaleDateString(locale),
    },
    milestone_celebration: { achievement: fields.achievement.trim() },
  };
  return { ...byType[type], language };
}
