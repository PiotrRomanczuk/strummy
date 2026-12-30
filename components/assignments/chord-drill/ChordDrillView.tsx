import Link from 'next/link';
import { getLocale, getTranslations } from 'next-intl/server';

import { Button } from '@/components/ui/button';
import { getVoicingById } from '@/lib/music-theory/chord-voicings';
import type { AssignmentStatus, ChordDrill, ChordDrillResult } from '@/schemas/AssignmentSchema';
import { formatLongDate } from '../detail/assignment-detail.helpers';

type Props = {
  assignmentId: string;
  drill: ChordDrill;
  result: ChordDrillResult | null;
  /** Owning student — sees the "start drill" action. */
  canAct: boolean;
  /** A cancelled assignment takes no result, so there is nothing to start or wait for. */
  status: AssignmentStatus;
};

/** Detail-view chord drill (ASG-4): the chord set, the student's start action, and the captured score. */
export const ChordDrillView = async ({ assignmentId, drill, result, canAct, status }: Props) => {
  const [t, locale] = await Promise.all([getTranslations('Assignments'), getLocale()]);
  const isCancelled = status === 'cancelled';
  // With a score only when the teacher took the completion back: it is played again.
  const canStart = canAct && !isCancelled && (!result || status !== 'completed');
  const names = drill.chord_ids.map((id) => getVoicingById(id)?.name ?? id);

  return (
    <div>
      <div className="text-sm font-medium">
        {t('chordDrillViewLabel')} · {t('chordDrillChordCount', { count: names.length })}
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {names.map((name, i) => (
          <span
            key={`${name}-${i}`}
            className="rounded-[5px] bg-muted px-[7px] py-0.5 font-mono text-[11px] font-medium tracking-[.04em] text-muted-foreground"
          >
            {name}
          </span>
        ))}
      </div>

      {result && (
        <p className="mt-2 font-mono text-[12px] text-muted-foreground">
          {t('chordDrillScoreLine', {
            score: result.score,
            total: result.total,
            date: formatLongDate(result.completed_at, locale),
          })}
        </p>
      )}
      {canStart && (
        <Button asChild variant="secondary" size="sm" className="mt-3">
          <Link href={`/dashboard/skills/chord-quiz?drill=${assignmentId}`}>
            {t('chordDrillStartButton')}
          </Link>
        </Button>
      )}
      {!result && !canAct && !isCancelled && (
        <p className="mt-2 text-xs text-muted-foreground">{t('chordDrillAwaitingResult')}</p>
      )}
    </div>
  );
};
