import { getTranslations } from 'next-intl/server';

import { Progress } from '@/components/ui/progress';
import type { RecordingPathView } from '@/lib/songs/recording-path/recording-path.types';

import { SongRecordingAddButton } from '../recordings/SongRecordingsCard.AddButton';

/** The one thing to record now, and how much of the level is recorded. */
export const RecordingPathNext = async ({ path }: { path: RecordingPathView }) => {
  const t = await getTranslations('RecordingPath');
  const { next, done, total, percent } = path;
  const level = t(`levels.${path.levelId}`);

  return (
    <section
      aria-labelledby="recording-path-next"
      className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-card p-4"
    >
      {/* Said aloud when the card moves on. Not aria-live: an open window hides the page except for such elements. */}
      <div role="status" aria-atomic="false" className="min-w-0 flex-1 basis-56 space-y-1.5">
        {/* Focusable from code only: where the focus goes when the button is gone. */}
        <h2
          id="recording-path-next"
          tabIndex={-1}
          className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground outline-none"
        >
          {next ? t('next', { level }) : level}
        </h2>
        <p className="font-medium">
          {next ? next.step.title : t(done === total ? 'complete' : 'nothingReady')}
        </p>
        {next && (
          <p className="text-sm text-muted-foreground">
            {t('stage', { number: next.stageNumber, title: next.stageTitle })}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Progress
            value={percent}
            aria-label={t('progressLabel', { done, total })}
            className="h-1.5 w-40"
          />
          <span className="text-xs text-muted-foreground">
            {t('progress', { done, total, percent })}
          </span>
        </div>
      </div>
      <SongRecordingAddButton
        songId={next?.step.songId ?? null}
        songTitle={next?.step.title}
        isMain
      />
    </section>
  );
};
