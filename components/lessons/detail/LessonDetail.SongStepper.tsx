'use client';

import { useTranslations } from 'next-intl';

import {
  STAGES,
  STAGE_COLOR,
  stageLabelKey,
  type StageKey,
} from '@/components/songs/SongPrimitives';
import { cn } from '@/lib/utils';
import { useSongStage } from './useSongStage';

type Props = {
  lessonId: string;
  songId: string;
  initialStatus: string | null;
  readOnly: boolean;
  /** Mobile mockup: segments only, no stage names. */
  hideLabels?: boolean;
};

const chipTone = (idx: number, activeIdx: number): string => {
  if (idx === activeIdx) {
    return 'bg-[var(--gold-dim)] font-semibold text-[var(--ink)] ring-1 ring-[var(--gold)]';
  }
  return idx < activeIdx
    ? 'bg-[var(--gold-tint)] text-[var(--gold-2)]'
    : 'bg-[var(--rule-2)] text-[var(--ink-4)]';
};

/**
 * Per-song progress stepper (teacher: five named stages to click; student and
 * phone: a read-only bar). Stage names come from `Songs.stage*`, the same
 * source as the lessons list. A failed save restores the previous stage and
 * says so in text.
 */
export const LessonSongStepper = ({
  lessonId,
  songId,
  initialStatus,
  readOnly,
  hideLabels = false,
}: Props) => {
  const t = useTranslations('Songs');
  const tLessons = useTranslations('Lessons');
  const { status, hasError, isPending, commit } = useSongStage(lessonId, songId, initialStatus);
  const activeIdx = status ? STAGES.findIndex((stage) => stage.key === status) : -1;
  const label = (key: StageKey) => t(stageLabelKey(key));

  if (readOnly || hideLabels) {
    const color = status ? STAGE_COLOR[status] : undefined;
    const segmentClass = (i: number) =>
      cn('h-1.5 flex-1 rounded-sm p-0', i > activeIdx && 'bg-[var(--rule)]');
    return (
      <div className={cn('w-full', isPending && 'opacity-60')}>
        <div className="flex items-center gap-2">
          <div className="flex flex-1 items-center gap-[3px]">
            {STAGES.map((stage, i) =>
              readOnly ? (
                <div
                  key={stage.key}
                  title={label(stage.key)}
                  className={segmentClass(i)}
                  style={i <= activeIdx ? { background: color } : undefined}
                />
              ) : (
                <button
                  key={stage.key}
                  type="button"
                  onClick={() => commit(stage.key)}
                  disabled={isPending}
                  aria-label={t('setStatusTo', { label: label(stage.key) })}
                  aria-pressed={stage.key === status}
                  title={label(stage.key)}
                  className={cn(segmentClass(i), 'cursor-pointer border-0 disabled:cursor-wait')}
                  style={i <= activeIdx ? { background: color } : undefined}
                />
              )
            )}
          </div>
          {status && !hideLabels && (
            <span className="shrink-0 text-xs text-[var(--ink-3)]">{label(status)}</span>
          )}
        </div>
        {hasError && (
          <p role="alert" className="mt-1.5 text-xs text-[var(--danger)]">
            {tLessons('stageSaveFailed')}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className={cn('transition-opacity', isPending && 'opacity-60')}>
      <div className="flex flex-wrap gap-[3px]">
        {STAGES.map((stage, i) => (
          <button
            key={stage.key}
            type="button"
            onClick={() => commit(stage.key)}
            disabled={isPending}
            aria-label={t('setStatusTo', { label: label(stage.key) })}
            aria-pressed={stage.key === status}
            className={cn(
              'cursor-pointer whitespace-nowrap rounded-md px-2 py-[5px] text-[10.5px] font-medium disabled:cursor-wait',
              chipTone(i, activeIdx)
            )}
          >
            {label(stage.key)}
          </button>
        ))}
      </div>
      {hasError && (
        <p role="alert" className="mt-1.5 text-xs text-[var(--danger)]">
          {tLessons('stageSaveFailed')}
        </p>
      )}
    </div>
  );
};
