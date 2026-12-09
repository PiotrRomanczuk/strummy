'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { Card } from '@/components/ui/card';
import { STAGES, stageLabelKey, type StageKey } from '@/components/songs/SongPrimitives';
import { cn } from '@/lib/utils';
import type { RepertoireSong } from '@/lib/services/student-home-repertoire-queries';

import { StudentRepertoireRow } from './StudentDashboard.Repertoire.Row';

type Props = { songs: RepertoireSong[]; agoBySong: Record<string, string | null> };
type Filter = 'all' | StageKey;

/** "Repertoire": every song with its key, stage pill and practice time, filtered by stage tabs. */
export function StudentRepertoireCard({ songs, agoBySong }: Props) {
  const t = useTranslations('StudentHome');
  const ts = useTranslations('Songs');
  const [filter, setFilter] = useState<Filter>('all');
  const shown = filter === 'all' ? songs : songs.filter((s) => s.status === filter);
  const mastered = songs.filter((s) => s.status === 'mastered').length;
  const filters: [Filter, string][] = [
    ['all', t('filterAll')],
    ...STAGES.map((s): [Filter, string] => [s.key, ts(stageLabelKey(s.key))]),
  ];

  return (
    <Card className="gap-0 overflow-hidden py-0">
      <div className="flex items-start justify-between gap-3 px-4 py-3.5">
        <div>
          <div className="font-medium">{t('repertoire')}</div>
          <div className="text-[12.5px] text-[var(--ink-4)]">
            {t('songCount', { count: songs.length })} · {t('masteredCount', { count: mastered })}
          </div>
        </div>
        <Link
          href="/dashboard/repertoire"
          className="text-[12.5px] whitespace-nowrap text-gold-ink hover:underline"
        >
          {t('allRepertoire')}
        </Link>
      </div>

      <div role="tablist" className="flex gap-1 overflow-x-auto px-4 pb-2">
        {filters.map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={filter === key}
            onClick={() => setFilter(key)}
            className={cn(
              'ui-tap flex-none rounded-full px-2.5 py-1 text-[12px] whitespace-nowrap',
              filter === key
                ? 'bg-[var(--rule-2)] font-medium text-[var(--ink)]'
                : 'text-[var(--ink-3)] hover:text-[var(--ink)]'
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <div className="border-t border-[var(--rule)] px-4 py-4 text-[13px] text-[var(--ink-3)]">
          {songs.length === 0 ? t('emptyRepertoire') : t('emptyFilter')}
        </div>
      ) : (
        shown.map((s) => (
          <StudentRepertoireRow key={s.songId} song={s} ago={agoBySong[s.songId] ?? null} />
        ))
      )}
    </Card>
  );
}
