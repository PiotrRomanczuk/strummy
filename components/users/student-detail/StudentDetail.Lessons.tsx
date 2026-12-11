'use client';

import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';

import { ToneBadge, type Tone } from '@/components/shared/ToneBadge';
import type { StudentRecentLesson } from '@/lib/services/student-detail-queries';
import {
  TAB_ROW_CLASS,
  TabCard,
  TabEmpty,
  TabLink,
  formatShortDate,
} from './StudentDetail.Section';

/** `Lessons.status*` keys. Local on purpose: the shared `lessonStatusLabel`
 *  lives in a module that imports the server Supabase client. */
const LESSON_STATUS_KEYS: Record<string, string> = {
  scheduled: 'statusScheduled',
  in_progress: 'statusInProgress',
  completed: 'statusCompleted',
  cancelled: 'statusCancelled',
};

const LESSON_STATUS_TONE: Record<string, Tone> = {
  scheduled: 'info',
  in_progress: 'gold',
  completed: 'success',
  cancelled: 'neutral',
};

type Props = {
  lessons: StudentRecentLesson[];
  studentId: string;
  /** Staff viewer: the "schedule" links show. */
  canEdit?: boolean;
};

const LessonRow = ({ lesson }: { lesson: StudentRecentLesson }) => {
  const t = useTranslations('Users');
  const tLessons = useTranslations('Lessons');
  const locale = useLocale();
  const status = lesson.status.toLowerCase();
  const statusKey = LESSON_STATUS_KEYS[status];

  return (
    <Link
      href={`/dashboard/lessons/${lesson.id}`}
      className={`ui-row text-inherit no-underline ${TAB_ROW_CLASS}`}
    >
      <span className="w-16 shrink-0 font-[family-name:var(--mono)] text-xs text-[var(--ink-4)]">
        {formatShortDate(lesson.scheduledAt, locale)}
      </span>
      <span
        className={`min-w-0 flex-1 truncate text-sm ${
          status === 'cancelled' ? 'text-[var(--ink-4)]' : 'font-medium text-[var(--ink)]'
        }`}
      >
        {lesson.title ?? t('detailLessonsUntitledFallback')}
      </span>
      <ToneBadge tone={LESSON_STATUS_TONE[status] ?? 'neutral'}>
        {statusKey ? tLessons(statusKey) : lesson.status}
      </ToneBadge>
    </Link>
  );
};

/** Recent lessons, design v2 1c: date · title · status badge, each row opens the lesson. */
export const LessonsCard = ({ lessons, studentId, canEdit = false }: Props) => {
  const t = useTranslations('Users');
  const scheduleHref = `/dashboard/lessons/new?studentId=${encodeURIComponent(studentId)}`;

  return (
    <TabCard
      title={t('detailTabLessons')}
      action={
        canEdit && lessons.length > 0 ? (
          <TabLink href={scheduleHref}>{t('detailNextLessonScheduleLink')}</TabLink>
        ) : undefined
      }
    >
      {lessons.length === 0 ? (
        <TabEmpty
          action={
            canEdit ? (
              <TabLink href={scheduleHref}>{t('detailLessonsScheduleFirst')}</TabLink>
            ) : null
          }
        >
          {t('detailLessonsEmpty')}
        </TabEmpty>
      ) : (
        <div>
          {lessons.map((lesson) => (
            <LessonRow key={lesson.id} lesson={lesson} />
          ))}
        </div>
      )}
    </TabCard>
  );
};
