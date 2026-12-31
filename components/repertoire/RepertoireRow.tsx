'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';

import { DataListCell, DataListRow, DataListTitle } from '@/components/shared/DataList';
import { DomainStatusBadge } from '@/components/shared/StatusBadge.Domain';
import type { StudentRepertoireWithSong } from '@/types/StudentRepertoire';

import { RepertoireRowDetail } from './RepertoireRow.Detail';
import { RepertoireRowToggle } from './RepertoireRow.Toggle';
import { formatRepertoireDate, joinMeta } from './repertoire-row.helpers';

type Props = {
  entry: StudentRepertoireWithSong;
  /** Students may edit notes + difficulty inline; otherwise read-only. */
  canEdit: boolean;
  template: string;
};

/**
 * One repertoire row: compact by default, expanding to the notes + difficulty
 * editor on demand (only the opened row mounts its editor). The stage is a v2
 * badge; the save error is a fixed Polish sentence, not the server's text.
 */
export const RepertoireRow = ({ entry, canEdit, template }: Props) => {
  const locale = useLocale();
  const t = useTranslations('Repertoire');
  const [isOpen, setIsOpen] = useState(false);
  const closeEditor = useCallback(() => setIsOpen(false), []);

  /** Surfaces a saved note on the collapsed row, so it is not invisible. */
  const hasNote = Boolean(entry.student_notes?.trim());
  const lastPracticed = entry.last_practiced_at
    ? formatRepertoireDate(entry.last_practiced_at, locale)
    : null;
  const terms = joinMeta(
    entry.goal_text ? t('goal', { goal: entry.goal_text }) : null,
    entry.due_date ? t('due', { date: formatRepertoireDate(entry.due_date, locale) }) : null
  );
  const stageBadge = <DomainStatusBadge group="songProgress" status={entry.current_status} />;

  return (
    <DataListRow
      template={template}
      mobileSplit
      mobileTrail={stageBadge}
      mobileMeta={joinMeta(entry.song.author, lastPracticed, terms)}
      detail={
        isOpen && canEdit ? <RepertoireRowDetail entry={entry} onSaved={closeEditor} /> : null
      }
    >
      <DataListTitle>
        <Link
          href={`/dashboard/songs/${entry.song.id}`}
          className="text-inherit no-underline max-md:inline-block max-md:min-w-11 max-md:max-w-full max-md:truncate max-md:py-[13px] max-md:align-top"
        >
          {entry.song.title}
        </Link>
        {terms && (
          <span className="mt-0.5 block text-[12.5px] not-italic text-[var(--ink-3)] max-md:hidden">
            {terms}
          </span>
        )}
      </DataListTitle>

      <DataListCell>{entry.song.author || '—'}</DataListCell>

      <DataListCell>{stageBadge}</DataListCell>

      <DataListCell mono align="right">
        {lastPracticed ?? '—'}
      </DataListCell>

      {canEdit ? (
        <RepertoireRowToggle
          title={entry.song.title}
          hasNote={hasNote}
          isOpen={isOpen}
          onToggle={() => setIsOpen((v) => !v)}
        />
      ) : (
        <span />
      )}
    </DataListRow>
  );
};
