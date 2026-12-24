'use client';

import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';

import type { PracticeSessionWithSong } from '@/app/actions/practice';
import { DataListActionCell, DataListRow } from '@/components/shared/DataList';

import { PracticeHistoryDelete } from './PracticeHistoryList.Delete';
import { durationParts } from './practice-format.helpers';
import { sessionLine, whenLabel } from './practice-session-line.helpers';

/** Session text, then the delete action (empty for older sessions). */
export const PRACTICE_ROW_TEMPLATE = 'minmax(0, 1fr) auto';

type Props = {
  session: PracticeSessionWithSong;
  allowUndo: boolean;
};

/** One session (design v2 3a): title or "Ogólna technika", note, mono line, "Usuń" for today's. */
export function PracticeHistoryRow({ session, allowUndo }: Props) {
  const t = useTranslations('Practice');
  const locale = useLocale();
  const { key, values } = durationParts(session.duration_minutes);
  // The song was deleted later: the session keeps its id, the student can no longer read its title.
  const title = session.song?.title ?? t(session.song_id ? 'unavailableSong' : 'generalTechnique');
  const description = [title, t(key, values), whenLabel(session.created_at, locale, t)].join(' · ');

  return (
    <DataListRow template={PRACTICE_ROW_TEMPLATE} dense mobileSplit>
      <div className="min-w-0 grow">
        {session.song ? (
          <Link
            href={`/dashboard/songs/${session.song.id}`}
            className="truncate font-[family-name:var(--serif)] italic text-[var(--ink)] no-underline hover:underline max-md:inline-block max-md:py-2"
          >
            {title}
          </Link>
        ) : (
          <div className="truncate text-[var(--ink)]">{title}</div>
        )}
        {session.notes && (
          <p className="m-0 mt-0.5 line-clamp-2 text-[13px] text-[var(--ink-3)]">{session.notes}</p>
        )}
        <div className="mt-0.5 font-[family-name:var(--mono)] text-xs text-[var(--ink-4)]">
          {sessionLine(session, locale, t)}
        </div>
      </div>
      <DataListActionCell>
        {allowUndo && session.canUndo && (
          <PracticeHistoryDelete sessionId={session.id} description={description} />
        )}
      </DataListActionCell>
    </DataListRow>
  );
}
