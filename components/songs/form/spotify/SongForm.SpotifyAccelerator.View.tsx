'use client';

import { Search } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import type { SearchResult } from './SongForm.SpotifyAccelerator';
import { SpotifyMatchCard } from './SongForm.SpotifyAccelerator.Match';

type Props = {
  query: string;
  matched: SearchResult | null;
  results: SearchResult[];
  isSearching: boolean;
  onQuery: (v: string) => void;
  onReset: () => void;
  onSelect: (r: SearchResult) => void;
};

/** Design v2 "Znajdź w Spotify" card: search row, results with "Użyj", the matched track. */
export const SpotifyAcceleratorView = ({
  query,
  matched,
  results,
  isSearching,
  onQuery,
  onReset,
  onSelect,
}: Props) => {
  const t = useTranslations('Songs');
  return (
    <div className="ui-spotify-acc mb-4 rounded-xl border border-border bg-card p-4">
      <div className="ui-spotify-acc-head mb-2.5 flex items-center gap-2 text-sm">
        <span aria-hidden="true" className="size-2 rounded-full bg-[var(--brand-spotify)]" />
        <b>{t('formSpotifyAcceleratorTitle')}</b>
        <span className="text-muted-foreground">{t('formSpotifyAcceleratorSub')}</span>
      </div>
      <div className="flex gap-2.5">
        <label className="ui-spotify-acc-field flex min-h-11 flex-1 items-center gap-2.5 rounded-lg border border-input bg-background px-3.5 focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/25">
          <Search
            size={14}
            strokeWidth={1.6}
            className="text-muted-foreground"
            aria-hidden="true"
          />
          <input
            value={matched ? `${matched.name} — ${matched.artist}` : query}
            onChange={(e) => onQuery(e.target.value)}
            placeholder={t('formSpotifySearchPlaceholder')}
            aria-label={t('formSpotifySearchPlaceholder')}
            className="min-w-0 flex-1 bg-transparent text-base outline-none md:text-sm"
          />
          {isSearching && (
            <span className="font-mono text-[11px] text-muted-foreground">
              {t('formSpotifySearchingLabel')}
            </span>
          )}
        </label>
        {matched && (
          <Button type="button" variant="secondary" onClick={onReset}>
            {t('formSpotifySearchAgainButton')}
          </Button>
        )}
      </div>
      {results.length > 0 && (
        <ul className="mt-2.5 overflow-hidden rounded-lg border border-border">
          {results.slice(0, 6).map((r) => (
            <li key={r.id} className="border-b border-border last:border-b-0">
              <button
                type="button"
                onClick={() => onSelect(r)}
                className="ui-row flex min-h-11 w-full cursor-pointer items-center gap-2.5 bg-transparent px-3 py-2 text-left hover:bg-accent"
              >
                {r.coverUrl && (
                  // eslint-disable-next-line @next/next/no-img-element -- tiny 3rd-party thumbnail in a search dropdown
                  <img src={r.coverUrl} alt="" width={28} height={28} className="rounded" />
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium">{r.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {[r.artist, r.release_date?.slice(0, 4)].filter(Boolean).join(' · ')}
                  </span>
                </span>
                <span className="rounded-[7px] border border-border px-3 py-1 text-[12.5px] font-medium">
                  {t('formSpotifyUse')}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {matched && <SpotifyMatchCard matched={matched} />}
    </div>
  );
};
