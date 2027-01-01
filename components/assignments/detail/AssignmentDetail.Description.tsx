import Link from 'next/link';
import { getLocale, getTranslations } from 'next-intl/server';

import { Card } from '@/components/ui/card';
import type { AssignmentDetail as AssignmentDetailRow } from '@/lib/services/assignment-detail-queries';
import { EYEBROW_CLASS, SUBMISSION_TYPE_KEYS, formatLongDate } from './assignment-detail.helpers';

const LINK_CLASS =
  'text-right font-medium text-foreground hover:underline max-md:-my-3.5 max-md:inline-flex max-md:min-h-11 max-md:items-center';

const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="flex items-baseline justify-between gap-4 py-1.5 text-sm">
    <dt className="text-muted-foreground">{label}</dt>
    <dd className="m-0 text-right">{children}</dd>
  </div>
);

/** "Description" card: the brief plus Song / Lesson / Goal / Submit-as rows. */
export const AssignmentDetailDescription = async ({
  assignment,
}: {
  assignment: AssignmentDetailRow;
}) => {
  const [t, locale] = await Promise.all([getTranslations('Assignments'), getLocale()]);
  const { song, lesson, dailyTargetMinutes } = assignment;

  return (
    <Card className="gap-0 p-5">
      <h2 className={EYEBROW_CLASS}>{t('createFormBriefLabel')}</h2>
      <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-foreground">
        {assignment.description ?? (
          <span className="italic text-muted-foreground">{t('detailNoDescription')}</span>
        )}
      </p>
      <dl className="mt-4 border-t border-border pt-3">
        {song && (
          <Row label={t('detailRowSong')}>
            <Link href={`/dashboard/songs/${song.id}`} className={LINK_CLASS}>
              {song.title}
              {song.author ? ` — ${song.author}` : ''}
            </Link>
          </Row>
        )}
        {lesson && (
          <Row label={t('detailRowLesson')}>
            <Link href={`/dashboard/lessons/${lesson.id}`} className={LINK_CLASS}>
              {formatLongDate(lesson.scheduledAt, locale)}
            </Link>
          </Row>
        )}
        {dailyTargetMinutes != null && (
          <Row label={t('detailRowTarget')}>
            {t('createFormMinPerDay', { minutes: dailyTargetMinutes })}
          </Row>
        )}
        <Row label={t('detailRowSubmitAs')}>
          {t(SUBMISSION_TYPE_KEYS[assignment.submissionType] ?? 'submissionTypeSelfReport')}
        </Row>
      </dl>
    </Card>
  );
};
