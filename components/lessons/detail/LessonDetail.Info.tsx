import type { ReactNode } from 'react';
import Link from 'next/link';
import { getLocale, getTranslations } from 'next-intl/server';

import { DesignCard, DesignCardHeader } from '@/components/shared/DesignCard';
import type { LessonDetail } from '@/lib/services/lesson-detail-queries';

import {
  formatLessonDuration,
  formatLessonFullDateTime,
  lessonFormatLabel,
  studentLevelLabel,
} from '../lesson-format.helpers';

const LINK = 'text-[var(--gold-ink)] hover:underline';

const InfoLine = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex items-baseline justify-between gap-3 border-t border-[var(--rule-2)] px-6 py-2 text-[13px] text-[var(--ink)]">
    <span className="shrink-0 text-[var(--ink-3)]">{label}</span>
    <span className="min-w-0 text-right">{children}</span>
  </div>
);

/** "Informacje o lekcji": term, length, format, student (link for staff only), number. */
export const LessonInfoCard = async ({
  lesson,
  studentDisplay,
  counterpartFirstName,
  canLinkStudent = false,
}: {
  lesson: LessonDetail;
  studentDisplay: string;
  counterpartFirstName: string;
  /** Staff may open the student's profile; the student themselves may not. */
  canLinkStudent?: boolean;
}) => {
  const t = await getTranslations('Lessons');
  const tUsers = await getTranslations('Users');
  const locale = await getLocale();
  const duration = formatLessonDuration(lesson.durationMinutes);
  const format = lessonFormatLabel(lesson.format, t);
  const level = studentLevelLabel(lesson.studentLevel, tUsers);
  return (
    <DesignCard testId="lesson-info-card">
      <DesignCardHeader eyebrow={t('detailsEyebrow')} title={t('lessonInfoTitle')} />
      <InfoLine label={t('fieldScheduled')}>
        {formatLessonFullDateTime(lesson.scheduledAt, locale)}
      </InfoLine>
      {duration && (
        <InfoLine label={t('fieldDuration')}>
          <span className="font-[family-name:var(--mono)]">{duration}</span>
        </InfoLine>
      )}
      {format && <InfoLine label={t('fieldFormat')}>{format}</InfoLine>}
      <InfoLine label={t('fieldStudent')}>
        {canLinkStudent ? (
          <Link href={`/dashboard/users/${lesson.studentId}`} className={LINK}>
            {studentDisplay}
          </Link>
        ) : (
          studentDisplay
        )}
        {level && <span className="text-[var(--ink-3)]"> · {level}</span>}
      </InfoLine>
      <InfoLine label={t('fieldSequence')}>
        {lesson.lessonTeacherNumber != null
          ? t('sequenceWithNumber', {
              number: lesson.lessonTeacherNumber,
              name: counterpartFirstName,
            })
          : t('sequenceWithoutNumber', { name: counterpartFirstName })}
      </InfoLine>
      <div className="h-3" />
    </DesignCard>
  );
};
