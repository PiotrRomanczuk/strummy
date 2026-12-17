import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { STAGES, stageLabelKey, type StageKey } from '@/components/songs/SongPrimitives';
import { cn } from '@/lib/utils';
import type { RepertoireSong } from '@/lib/services/student-home-repertoire-queries';

import { stageBadgeClass } from './student-home-stage.helpers';

const isStage = (s: string): s is StageKey => STAGES.some((st) => st.key === s);

const minutesLabel = (m: number) => (m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${m % 60}m`);

/** One song: key · capo, title with author, stage pill, minutes and last practised. */
export function StudentRepertoireRow({ song, ago }: { song: RepertoireSong; ago: string | null }) {
  const t = useTranslations('StudentHome');
  const ts = useTranslations('Songs');
  const stage = isStage(song.status) ? ts(stageLabelKey(song.status)) : song.status;
  const key = [song.musicalKey ?? '—', song.capo ? t('capo', { count: song.capo }) : null]
    .filter(Boolean)
    .join(' · ');

  return (
    <Link
      href={`/dashboard/songs/${song.songId}`}
      data-slot="student-song-row"
      className="flex items-center gap-3 border-t border-[var(--rule)] px-4 py-3 text-inherit no-underline hover:bg-[var(--rule-2)]"
    >
      <span className="w-20 flex-none font-[family-name:var(--mono)] text-[10px] font-medium tracking-[.08em] text-[var(--ink-4)] uppercase">
        {key}
      </span>
      <div className="min-w-0 flex-1">
        <span className="italic">{song.title}</span>
        {song.author && <span className="text-[12px] text-[var(--ink-3)]"> · {song.author}</span>}
      </div>
      <div className="hidden text-right font-[family-name:var(--mono)] text-[11px] text-[var(--ink-4)] sm:block">
        <div>{minutesLabel(song.minutes)}</div>
        {ago && <div>{t('agoShort', { time: ago })}</div>}
      </div>
      <span
        className={cn(
          'inline-flex flex-none rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap',
          stageBadgeClass(song.status)
        )}
      >
        {stage}
      </span>
    </Link>
  );
}
