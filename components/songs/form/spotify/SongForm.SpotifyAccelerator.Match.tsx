'use client';

import { useTranslations } from 'next-intl';

import type { SearchResult } from './SongForm.SpotifyAccelerator';

const formatDuration = (ms: number): string => {
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

const initials = (name: string): string =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();

/** The matched-track row under the accelerator: art, name, year · length, filled badge. */
export const SpotifyMatchCard = ({ matched }: { matched: SearchResult }) => {
  const t = useTranslations('Songs');
  return (
    <div className="mt-2.5 flex items-center gap-3 rounded-lg border border-border p-2.5">
      {matched.coverUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- Spotify album art
        <img src={matched.coverUrl} alt="" width={40} height={40} className="rounded" />
      ) : (
        <div className="grid size-10 place-items-center rounded bg-gradient-to-br from-[var(--danger)] to-[var(--gold)] font-serif text-sm text-white">
          {initials(matched.name)}
        </div>
      )}
      <div className="min-w-0 flex-1">
        <div className="truncate text-[13px] font-medium">{matched.name}</div>
        <div className="truncate text-xs text-muted-foreground">
          {[matched.artist, matched.release_date?.slice(0, 4), formatDuration(matched.duration_ms)]
            .filter(Boolean)
            .join(' · ')}
        </div>
      </div>
      <span className="rounded-full bg-[var(--gold-tint)] px-2 py-0.5 text-[11px] font-medium text-gold-ink">
        {t('formSpotifyAutoFilled')}
      </span>
    </div>
  );
};
