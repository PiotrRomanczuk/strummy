import { getTranslations } from 'next-intl/server';

import type { PracticeSessionWithSong } from '@/app/actions/practice';

import { PracticeHistoryList } from './PracticeHistoryList';

type Props = {
  sessions: PracticeSessionWithSong[];
  /** True when more sessions exist than are listed: the header says "last N". */
  isTruncated: boolean;
  canUndo: boolean;
};

/** The history card: title, the "ostatnie 50 sesji" caption when cut, the rows. */
export async function PracticeHistory({ sessions, isTruncated, canUndo }: Props) {
  const t = await getTranslations('Practice');

  return (
    <section aria-labelledby="practice-history-title">
      <div className="flex items-baseline justify-between gap-2 rounded-t-[10px] border border-[var(--rule)] bg-[var(--card)] px-4 py-3">
        <h2 id="practice-history-title" className="m-0 text-sm font-semibold">
          {t('historyTitle')}
        </h2>
        {isTruncated && (
          <span className="font-[family-name:var(--mono)] text-xs text-[var(--ink-4)]">
            {t('historyLimit', { count: sessions.length })}
          </span>
        )}
      </div>
      <PracticeHistoryList sessions={sessions} canUndo={canUndo} />
    </section>
  );
}
