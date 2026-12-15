import { getLocale, getTranslations } from 'next-intl/server';

import { ListDetailPanel } from '@/components/shared/ListDetailPanel';
import { STAGE_LABEL_KEYS, type StageKey } from '@/components/songs/SongPrimitives';
import { getLessonDetail } from '@/lib/services/lesson-detail-queries';
import type { LessonRow } from '@/lib/services/lessons-queries';
import { lessonStatusLabel } from '@/lib/services/lessons-queries';
import { cn } from '@/lib/utils';

import { formatLessonClock, formatLessonDuration } from './lesson-format.helpers';
import { isOverdue } from './lessons-list-groups.helpers';
import { SONG_STAGE_TEXT_CLASS } from './lessons-list.constants';
import { LessonStatusBadge } from './LessonsList.RowCells';
import { buildHref, type LessonsListFilters } from './lessons-list.helpers';

type Props = {
  lesson: LessonRow;
  filters: LessonsListFilters;
  showStudent: boolean;
  now: Date;
};

const Fact = ({ label, value }: { label: string; value: string }) => (
  <div className="flex justify-between gap-3 border-t border-[var(--rule-2)] py-[7px] text-[13px]">
    <span className="text-[var(--ink-4)]">{label}</span>
    <span className="text-right text-[var(--ink)]">{value}</span>
  </div>
);

/**
 * Repertoire stages are stored as snake_case enums and rendered through
 * `STAGE_LABEL_KEYS` + `t()`, as on the repertoire page. An unknown status
 * falls back to the raw string: a new enum member should look wrong, not empty.
 */
const stageLabel = (status: string | null, t: (key: string) => string): string => {
  if (!status) return '—';
  const key = STAGE_LABEL_KEYS[status as StageKey];
  return key ? t(key) : status;
};

/**
 * Slide-in lesson detail (design v2, 1a): status and number, title, facts,
 * songs with their stage. A lighter view of `/dashboard/lessons/[id]`; the
 * shell supplies "open full page" and "close".
 */
export const LessonsListPanel = async ({ lesson: l, filters, showStudent, now }: Props) => {
  const isStudentView = !showStudent;
  const [t, tSongs, locale] = await Promise.all([
    getTranslations('Lessons'),
    getTranslations('Songs'), // stage labels live under `Songs`
    getLocale(),
  ]);
  // The list row only carries a song *count*; titles come from the detail query.
  const detail = await getLessonDetail(l.id);
  const songs = detail?.songs ?? [];
  const title = l.title ?? t('untitledLesson');
  const date = new Date(l.scheduledAt).toLocaleDateString(locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const time =
    [formatLessonClock(l.scheduledAt, locale), formatLessonDuration(l.durationMinutes)]
      .filter(Boolean)
      .join(' · ') || '—';
  const person = showStudent
    ? [t('panelFactStudent'), l.studentName ?? l.studentEmail ?? t('studentFallback')]
    : [t('panelFactTeacher'), l.teacherName ?? l.teacherEmail ?? t('teacherFallback')];

  return (
    <ListDetailPanel
      label={t('panelLabel', { title })}
      eyebrow={t('panelEyebrow')}
      fullPageHref={`/dashboard/lessons/${l.id}`}
      closeHref={buildHref({ selected: undefined }, filters)}
      labels={{ openFullPage: t('openFullPage'), close: t('closePanel') }}
    >
      <div className="flex items-center justify-between gap-2">
        <LessonStatusBadge
          status={l.status}
          label={lessonStatusLabel(l.status, t, l.scheduledAt, isStudentView)}
          isOverdue={isOverdue(l.status, l.scheduledAt, now)}
          isStudentView={isStudentView}
        />
        <span className="font-[family-name:var(--mono)] text-[12px] text-[var(--ink-4)]">
          #{l.lessonNumber}
        </span>
      </div>
      <h2
        className={cn(
          'mb-3 mt-2 font-[family-name:var(--serif)] text-[19px] font-normal',
          !l.title && 'italic text-[var(--ink-4)]'
        )}
      >
        {title}
      </h2>
      <Fact label={t('panelFactDate')} value={date} />
      <Fact label={t('panelFactTime')} value={time} />
      <Fact label={person[0]} value={person[1]} />

      <div className="mb-2 mt-4 font-[family-name:var(--mono)] text-[11px] uppercase tracking-[.12em] text-[var(--ink-4)]">
        {t('colSongs')}
      </div>
      {songs.length === 0 ? (
        <p className="m-0 text-[12.5px] text-[var(--ink-4)]">{t('panelNoSongs')}</p>
      ) : (
        <ul className="m-0 list-none p-0">
          {songs.map((s) => (
            <li
              key={s.songId}
              className="flex justify-between gap-2.5 border-t border-[var(--rule-2)] py-[7px] text-[13px]"
            >
              <span className="min-w-0 truncate font-[family-name:var(--serif)] italic text-[var(--ink)]">
                {s.title}
              </span>
              <span
                className={cn(
                  'shrink-0 text-[12px]',
                  SONG_STAGE_TEXT_CLASS[s.status ?? ''] ?? 'text-[var(--ink-4)]'
                )}
              >
                {stageLabel(s.status, tSongs)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </ListDetailPanel>
  );
};
