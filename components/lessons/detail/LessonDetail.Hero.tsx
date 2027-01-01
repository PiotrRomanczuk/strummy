import { getLocale, getTranslations } from 'next-intl/server';

import { LessonStatusPill } from '@/components/lessons/LessonPrimitives';
import type { LessonDetail } from '@/lib/services/lesson-detail-queries';
import { lessonStatusColour, lessonStatusLabel } from '@/lib/services/lessons-queries';
import { cn } from '@/lib/utils';
import { formatLessonClockShort } from '../lesson-format.helpers';
import { LessonDateBlock } from './LessonDetail.DateBlock';
import { lessonMono, lessonSerif } from './lesson-detail.styles';

const FORMAT_KEYS: Record<string, string> = {
  in_person: 'formatInPerson',
  video: 'formatVideoCall',
};

/** Claude Design lesson hero: date block, status + number tag, title, time / student / format. */
export const LessonHero = async ({
  lesson,
  counterpartDisplay,
  isStudentView = false,
}: {
  lesson: LessonDetail;
  counterpartDisplay: string;
  isStudentView?: boolean;
}) => {
  const t = await getTranslations('Lessons');
  const locale = await getLocale();
  const time = [
    formatLessonClockShort(lesson.scheduledAt, locale),
    lesson.durationMinutes ? `${lesson.durationMinutes} min` : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const counterpartFirstName = counterpartDisplay.split(' ')[0];
  const formatKey = lesson.format ? FORMAT_KEYS[lesson.format] : undefined;
  const formatLabel = formatKey ? t(formatKey) : lesson.format;
  const studentName = lesson.studentName ?? lesson.studentEmail ?? t('studentFallback');

  return (
    <div className="flex items-start gap-5 pb-4 pt-5">
      <LessonDateBlock iso={lesson.scheduledAt} locale={locale} />
      <div className="min-w-0 flex-1">
        <div className="mb-2 flex flex-wrap items-center gap-2.5">
          <LessonStatusPill
            label={lessonStatusLabel(lesson.status, t, lesson.scheduledAt, isStudentView)}
            colour={lessonStatusColour(lesson.status, lesson.scheduledAt, isStudentView)}
          />
          {lesson.lessonTeacherNumber != null && (
            <span
              className={`${lessonMono} rounded bg-[var(--rule-2)] px-2 py-0.5 text-[11px] text-[var(--ink-3)]`}
            >
              {t('lessonNumberBadge', { number: lesson.lessonTeacherNumber })}
            </span>
          )}
          <span className={`${lessonMono} text-[11px] text-[var(--ink-4)]`}>
            {t('with')} {counterpartFirstName}
          </span>
        </div>
        <h1
          className={cn(
            lessonSerif,
            'm-0 text-[34px] font-normal leading-[1.08] tracking-[-0.02em]',
            lesson.title ? 'text-[var(--ink)]' : 'italic text-[var(--ink-4)]'
          )}
        >
          {lesson.title ?? t('untitledLesson')}
        </h1>
        <div className="mt-2.5 flex flex-wrap gap-x-[18px] gap-y-1 text-xs text-[var(--ink-3)]">
          <span className={lessonMono}>{time}</span>
          {isStudentView ? (
            lesson.teacherName && (
              <span>
                {t('colTeacher')}: {lesson.teacherName}
              </span>
            )
          ) : (
            <span>
              {t('colStudent')}: {studentName}
            </span>
          )}
          {formatLabel && <span>{formatLabel}</span>}
        </div>
      </div>
    </div>
  );
};
