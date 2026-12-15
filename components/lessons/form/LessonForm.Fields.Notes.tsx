'use client';

import { useTranslations } from 'next-intl';

import { FIELD, HINT, INPUT, LABEL, TEXTAREA } from './lesson-form.styles';

type Props = {
  title: string;
  notes: string;
  onTitle: (v: string) => void;
  onNotes: (v: string) => void;
};

/** Section IV — "Lesson plan notes": the plan, plus the lesson's list title. */
export const LessonFormFieldsNotes = ({ title, notes, onTitle, onNotes }: Props) => {
  const t = useTranslations('Lessons');
  return (
    <div className="flex flex-col gap-4">
      <div className={FIELD}>
        <label className={LABEL} htmlFor="lesson-title">
          {t('colTitle')}
        </label>
        <input
          id="lesson-title"
          className={INPUT}
          value={title}
          placeholder={t('titlePlaceholder')}
          onChange={(e) => onTitle(e.target.value)}
        />
      </div>
      <div className={FIELD}>
        <label className={LABEL} htmlFor="lesson-notes">
          {t('notesTitle')}
        </label>
        <textarea
          id="lesson-notes"
          className={TEXTAREA}
          value={notes}
          placeholder={t('notesPlaceholder')}
          onChange={(e) => onNotes(e.target.value)}
        />
        <span className={HINT}>{t('notesHint')}</span>
      </div>
    </div>
  );
};
