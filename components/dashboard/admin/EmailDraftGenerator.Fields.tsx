'use client';

import { useTranslations } from 'next-intl';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export type EmailType =
  'lesson_reminder' | 'progress_report' | 'payment_reminder' | 'milestone_celebration';

export interface EmailFieldValues {
  lessonDate: string;
  lessonTime: string;
  practiceSongs: string;
  amount: string;
  achievement: string;
}

export const EMPTY_EMAIL_FIELDS: EmailFieldValues = {
  lessonDate: '',
  lessonTime: '',
  practiceSongs: '',
  amount: '',
  achievement: '',
};

interface FieldsProps {
  type: EmailType;
  values: EmailFieldValues;
  onChange: (patch: Partial<EmailFieldValues>) => void;
}

/** Inputs that depend on the kind of message (all optional). */
export function EmailDraftFields({ type, values, onChange }: FieldsProps) {
  const t = useTranslations('AI');

  if (type === 'lesson_reminder') {
    return (
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="space-y-2">
          <Label>{t('emailLessonDate')}</Label>
          <Input
            type="date"
            value={values.lessonDate}
            onChange={(e) => onChange({ lessonDate: e.target.value })}
          />
        </div>
        <div className="space-y-2">
          <Label>{t('emailLessonTime')}</Label>
          <Input
            type="time"
            value={values.lessonTime}
            onChange={(e) => onChange({ lessonTime: e.target.value })}
          />
        </div>
        <div className="space-y-2">
          <Label>{t('emailSongsToPractice')}</Label>
          <Input
            value={values.practiceSongs}
            onChange={(e) => onChange({ practiceSongs: e.target.value })}
            placeholder={t('emailSongsPlaceholder')}
          />
        </div>
      </div>
    );
  }

  if (type === 'payment_reminder') {
    return (
      <div className="space-y-2">
        <Label>{t('emailAmountDue')}</Label>
        <Input
          value={values.amount}
          onChange={(e) => onChange({ amount: e.target.value })}
          placeholder={t('emailAmountPlaceholder')}
        />
      </div>
    );
  }

  if (type === 'milestone_celebration') {
    return (
      <div className="space-y-2">
        <Label>{t('emailAchievement')}</Label>
        <Input
          value={values.achievement}
          onChange={(e) => onChange({ achievement: e.target.value })}
          placeholder={t('emailAchievementPlaceholder')}
        />
      </div>
    );
  }

  return null;
}
