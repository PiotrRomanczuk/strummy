'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import { useLocale } from 'next-intl';

import { DataListCell, DataListRow, DataListTitle } from '@/components/shared/DataList';
import { DomainStatusBadge } from '@/components/shared/StatusBadge.Domain';
import type { StudentRepertoireWithSong } from '@/types/StudentRepertoire';

import { RepertoireRowDetail } from './RepertoireRow.Detail';
import { RepertoireRowToggle } from './RepertoireRow.Toggle';
import { buildMobileMeta, formatRepertoireDate } from './repertoire-row.helpers';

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
  const [isOpen, setIsOpen] = useState(false);
  const closeEditor = useCallback(() => setIsOpen(false), []);

  /** Surfaces a saved note on the collapsed row, so it is not invisible. */
  const hasNote = Boolean(entry.student_notes?.trim());
  const lastPracticed = entry.last_practiced_at
    ? formatRepertoireDate(entry.last_practiced_at, locale)
    : null;
  const stageBadge = <DomainStatusBadge group="songProgress" status={entry.current_status} />;

  return (
    <DataListRow
      template={template}
      mobileSplit
      mobileTrail={stageBadge}
      mobileMeta={buildMobileMeta(entry.song.author, lastPracticed)}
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
