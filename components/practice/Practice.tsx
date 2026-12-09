import { getTranslations } from 'next-intl/server';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PracticeLogForm, type RepertoireSongOption } from './PracticeLogForm';
import { PracticeHistoryList } from './PracticeHistoryList';
import type { PracticeSessionWithSong, PracticeTotals } from '@/app/actions/practice';

interface PracticeProps {
  sessions: PracticeSessionWithSong[];
  /** Every session of the student, not only the listed ones (#2897). */
  totals: PracticeTotals;
  songs: RepertoireSongOption[];
  /** Students log + undo; staff viewing a student see read-only history. */
  isOwnPractice: boolean;
}

/**
 * Practice surface (spec 05). Log form + session history with
 * same-day undo. Server component — interactivity lives in the leaf
 * client components.
 */
export async function Practice({ sessions, totals, songs, isOwnPractice }: PracticeProps) {
  const t = await getTranslations('Practice');

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{t('pageTitle')}</h1>
        <p className="text-sm text-muted-foreground">
          {t(totals.sessionCount === 1 ? 'summarySingular' : 'summaryPlural', {
            count: totals.sessionCount,
            minutes: totals.totalMinutes,
          })}
        </p>
      </div>

      {isOwnPractice && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">{t('logSessionTitle')}</CardTitle>
          </CardHeader>
          <CardContent>
            <PracticeLogForm songs={songs} />
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">{t('historyTitle')}</CardTitle>
        </CardHeader>
        <CardContent>
          <PracticeHistoryList sessions={sessions} canUndo={isOwnPractice} />
        </CardContent>
      </Card>
    </div>
  );
}
