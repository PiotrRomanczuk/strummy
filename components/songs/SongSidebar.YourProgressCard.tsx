import { getTranslations } from 'next-intl/server';

import type { ViewerSongEntry } from '@/lib/services/song-detail-queries';
import { SHOW_PRACTICE_FEATURES } from '@/lib/config/features';

import { Card, CardHeader, STAGES, StageStepper, stageLabelKey } from './SongPrimitives';
import { SongSidebarRow } from './SongSidebar.Row';
import { minutesLabel } from './song-format.helpers';

type Props = {
  entry: ViewerSongEntry | null;
  /** False for non-students (a parent, or a teacher previewing the page). */
  canPick: boolean;
};

/**
 * The student's own journey on this song (design v2 1b): five stages, the current one named with "stage N of 5"
 * and what comes next. Adding to / removing from the repertoire lives in the header, not here.
 */
export const YourProgressCard = async ({ entry, canPick }: Props) => {
  const [t, d] = await Promise.all([getTranslations('Songs'), getTranslations('Songs.detailPage')]);
  const index = entry ? STAGES.findIndex((s) => s.key === entry.status) : -1;
  const next = STAGES[index + 1];

  return (
    <Card>
      <CardHeader eyebrow={t('yourPracticeEyebrow')} title={t('progressTitle')} />
      <div className="px-5 pb-5 md:px-6">
        {entry ? (
          <div className="flex flex-col gap-2">
            <StageStepper status={entry.status} t={t} />
            <p className="m-0 mt-1 text-[13px]">
              <b className="font-medium">{t(stageLabelKey(entry.status))}</b>{' '}
              <span className="text-[var(--ink-4)]">
                · {d('stageOf', { n: index + 1, total: STAGES.length })}
              </span>
            </p>
            {next && (
              <p className="m-0 text-[13px] text-[var(--ink-4)]">
                {d('nextStage', { stage: t(stageLabelKey(next.key)) })}
              </p>
            )}
            {/* Practice time is off at the flag (#614); the stages are independent of it. */}
            {SHOW_PRACTICE_FEATURES && (
              <SongSidebarRow label={t('statPracticeTime')}>
                {minutesLabel(entry.totalPracticeMinutes)}
              </SongSidebarRow>
            )}
          </div>
        ) : (
          <p className="m-0 font-serif text-sm italic text-[var(--ink-4)]">
            {canPick ? t('notInRepertoirePickable') : t('notInRepertoire')}
          </p>
        )}
      </div>
    </Card>
  );
};
