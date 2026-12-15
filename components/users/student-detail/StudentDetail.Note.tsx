'use client';

import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';

import type { StudentRecentLesson } from '@/lib/services/student-detail-queries';

import { OV_LINK, OvCard, OvCardHead, OvRow } from './overview/StudentDetail.OverviewCard';
import { relativeDaysLabel } from '../student-labels.helpers';

/**
 * "Teacher notes": the teacher's "Goals / notes" from the student form, then
 * the notes from the latest lessons, newest first, the latest one flagged.
 * Before #3744 the goals were written by the form and shown nowhere.
 */
export const TeacherNoteCard = ({
  lessons,
  goals = null,
}: {
  lessons: StudentRecentLesson[];
  goals?: string | null;
}) => {
  const t = useTranslations('Users');
  const locale = useLocale();
  const notes = lessons.filter((l) => l.notes && l.notes.trim()).slice(0, 3);
  return (
    <OvCard>
      <OvCardHead title={t('detailNoteTitle')} />
      {goals && (
        <OvRow className="items-start">
          <div className="min-w-0 flex-1" data-testid="student-goals-note">
            <div className="text-[12px] text-[var(--ink-4)]">{t('fieldsBillingGoalsLabel')}</div>
            <p className="mt-1 whitespace-pre-line leading-normal text-[var(--ink-2)]">{goals}</p>
          </div>
        </OvRow>
      )}
      {notes.length === 0 && !goals && (
        <p className="px-[18px] py-4 text-[13.5px] italic text-[var(--ink-4)]">
          {t('detailNoteEmpty')}
        </p>
      )}
      {notes.map((n, i) => (
        <OvRow key={n.id} className="items-start">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-[12px] text-[var(--ink-4)]">
              <span className="font-[family-name:var(--mono)]">
                {relativeDaysLabel(n.scheduledAt, locale)}
              </span>
              {i === 0 && (
                <span className="rounded-full border border-[var(--rule)] bg-[var(--ivory)] px-2 py-px text-[11px] text-[var(--ink-3)]">
                  {t('detailNoteLatest')}
                </span>
              )}
            </div>
            <p className="mt-1 leading-normal text-[var(--ink-2)]">{n.notes}</p>
            <Link href={`/dashboard/lessons/${n.id}`} className={`${OV_LINK} mt-1 inline-block`}>
              {t('detailNoteOpenLessonLink')}
            </Link>
          </div>
        </OvRow>
      ))}
    </OvCard>
  );
};
