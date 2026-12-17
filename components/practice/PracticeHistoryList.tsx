'use client';

import { useTranslations } from 'next-intl';

import type { PracticeSessionWithSong } from '@/app/actions/practice';
import { DataList } from '@/components/shared/DataList';
import EmptyState from '@/components/shared/EmptyState';

import { PracticeHistoryRow, PRACTICE_ROW_TEMPLATE } from './PracticeHistoryList.Row';

interface PracticeHistoryListProps {
  sessions: PracticeSessionWithSong[];
  canUndo?: boolean;
}

/** The rows of the history card (DataList hung under the card's title strip); an empty log says how to start. */
export function PracticeHistoryList({ sessions, canUndo = true }: PracticeHistoryListProps) {
  const t = useTranslations('Practice');

  return (
    <>
      <DataList
        attached
        dense
        template={PRACTICE_ROW_TEMPLATE}
        columns={[{ label: t('historyColumnSession') }, { label: '' }]}
        empty={<EmptyState variant="table-cell" title={t('emptyHistoryState')} />}
      >
        {sessions.map((session) => (
          <PracticeHistoryRow key={session.id} session={session} allowUndo={canUndo} />
        ))}
      </DataList>
      {canUndo && sessions.some((s) => s.canUndo) && (
        <p className="m-0 px-4 py-2.5 text-[13px] text-[var(--ink-4)]">{t('onlyTodayHint')}</p>
      )}
    </>
  );
}
