'use client';

import { useTranslations } from 'next-intl';

import type { PracticeSessionWithSong } from '@/app/actions/practice';

import { PracticeHistoryRow } from './PracticeHistoryList.Row';

interface PracticeHistoryListProps {
  sessions: PracticeSessionWithSong[];
  canUndo?: boolean;
}

/** The rows of the history card; an empty log says how to start. */
export function PracticeHistoryList({ sessions, canUndo = true }: PracticeHistoryListProps) {
  const t = useTranslations('Practice');

  if (sessions.length === 0) {
    return (
      <p className="m-0 px-4 py-8 text-center text-sm text-[var(--ink-3)]">
        {t('emptyHistoryState')}
      </p>
    );
  }

  return (
    <>
      <ul className="m-0 list-none p-0">
        {sessions.map((session) => (
          <PracticeHistoryRow key={session.id} session={session} allowUndo={canUndo} />
        ))}
      </ul>
      {canUndo && sessions.some((s) => s.canUndo) && (
        <p className="m-0 px-4 py-2.5 text-[13px] text-[var(--ink-4)]">{t('onlyTodayHint')}</p>
      )}
    </>
  );
}
