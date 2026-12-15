'use client';

import { useTranslations } from 'next-intl';

import { STAGES, STAGE_COLOR, stageLabelKey } from '@/components/songs/SongPrimitives';
import { cn } from '@/lib/utils';

import { useSongStage } from './useSongStage';

const stepButtonClass =
  'ui-tap flex-1 cursor-pointer rounded-lg border px-3 text-[13px] font-medium disabled:cursor-not-allowed disabled:opacity-50';

/**
 * Phone stage control of one song: a bar with the stage name and "← Etap" /
 * "Etap →" (44 px targets). Shares `useSongStage` with the desktop stepper, so
 * a failed save rolls back and says so.
 */
export const MobileSongStage = ({
  lessonId,
  songId,
  songTitle,
  initialStatus,
}: {
  lessonId: string;
  songId: string;
  songTitle: string;
  initialStatus: string | null;
}) => {
  const t = useTranslations('Songs');
  const tLessons = useTranslations('Lessons');
  const { status, hasError, isPending, commit } = useSongStage(lessonId, songId, initialStatus);
  const activeIdx = status ? STAGES.findIndex((stage) => stage.key === status) : -1;
  const color = status ? STAGE_COLOR[status] : undefined;
  const step = (delta: number) => {
    const target = STAGES[activeIdx + delta];
    if (target) commit(target.key);
  };

  return (
    <div className={cn('mt-3', isPending && 'opacity-70')}>
      <div className="flex items-center gap-1" aria-hidden="true">
        {STAGES.map((stage, i) => (
          <div
            key={stage.key}
            className={cn('h-1.5 flex-1 rounded-sm', i > activeIdx && 'bg-[var(--rule)]')}
            style={i <= activeIdx ? { background: color } : undefined}
          />
        ))}
      </div>
      <p role="status" className="mt-1.5 mb-0 text-xs text-[var(--ink-3)]">
        {status ? t(stageLabelKey(status)) : '—'}
      </p>
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          onClick={() => step(-1)}
          disabled={isPending || activeIdx <= 0}
          aria-label={tLessons('stagePreviousAria', { title: songTitle })}
          className={cn(
            stepButtonClass,
            'border-[var(--rule)] bg-[var(--card)] text-[var(--ink-2)]'
          )}
        >
          {tLessons('stagePrevious')}
        </button>
        <button
          type="button"
          onClick={() => step(1)}
          disabled={isPending || activeIdx >= STAGES.length - 1}
          aria-label={tLessons('stageNextAria', { title: songTitle })}
          className={cn(stepButtonClass, 'border-[var(--ink)] bg-[var(--ink)] text-[var(--paper)]')}
        >
          {tLessons('stageNext')}
        </button>
      </div>
      {hasError && (
        <p role="alert" className="mt-1.5 mb-0 text-xs text-[var(--danger)]">
          {tLessons('stageSaveFailed')}
        </p>
      )}
    </div>
  );
};
