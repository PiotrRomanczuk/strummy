import { getTranslations } from 'next-intl/server';

import type { PracticeSessionWithSong, PracticeTotals } from '@/app/actions/practice';

import { PracticeHistory } from './Practice.History';
import { PracticeLoadError } from './Practice.LoadError';
import { PracticeLogForm, type RepertoireSongOption } from './PracticeLogForm';
import { durationParts } from './practice-format.helpers';

interface PracticeProps {
  sessions: PracticeSessionWithSong[];
  /** Every session of the student, not only the listed ones (#2897). */
  totals: PracticeTotals;
  songs: RepertoireSongOption[];
  /** Students log + undo; staff viewing a student see read-only history. */
  isOwnPractice: boolean;
  /** The history could not be read: its slot shows the load error, the log form stays. */
  loadFailed?: boolean;
}

/**
 * Practice surface (design v2 3a/3b): eyebrow, title and totals; the log form
 * (400 px) beside the history, the form above it on phones. Server component:
 * interactivity lives in the leaf client components.
 */
export async function Practice({
  sessions,
  totals,
  songs,
  isOwnPractice,
  loadFailed = false,
}: PracticeProps) {
  const t = await getTranslations('Practice');
  const { key, values } = durationParts(totals.totalMinutes);

  return (
    <div className="ui-dash-page min-h-full bg-[var(--ivory)] text-[13px] text-[var(--ink)]">
      <div className="mb-5">
        <div className="font-[family-name:var(--mono)] text-[11px] uppercase tracking-[0.12em] text-[var(--ink-4)]">
          {t('eyebrow')}
        </div>
        <h1 className="m-0 font-[family-name:var(--serif)] text-[30px] font-medium tracking-[-0.02em]">
          {t('pageTitle')}
        </h1>
        {!loadFailed && (
          <p className="mb-0 mt-1 text-sm text-[var(--ink-3)]">
            {t('summary', { count: totals.sessionCount, duration: t(key, values) })}
          </p>
        )}
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[400px_minmax(0,1fr)]">
        {isOwnPractice && (
          <section className="rounded-[10px] border border-[var(--rule)] bg-[var(--card)] p-5">
            <h2 className="m-0 mb-4 font-[family-name:var(--serif)] text-lg font-medium">
              {t('logSessionTitle')}
            </h2>
            <PracticeLogForm songs={songs} />
          </section>
        )}

        {loadFailed ? (
          <PracticeLoadError />
        ) : (
          <PracticeHistory
            sessions={sessions}
            isTruncated={totals.sessionCount > sessions.length}
            canUndo={isOwnPractice}
          />
        )}
      </div>
    </div>
  );
}
