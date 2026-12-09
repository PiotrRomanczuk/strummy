'use client';

import { useState, type ReactNode } from 'react';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';

export const SONG_TABS = ['chords', 'lyrics', 'tabs', 'production'] as const;
export type SongTab = (typeof SONG_TABS)[number];

type Props = {
  chords: ReactNode;
  lyrics: ReactNode;
  /** Tablature; omitted when the song has none, so no empty tab shows. */
  tabs?: ReactNode;
  /** Staff-only content-production tab; omitted for students. */
  production?: ReactNode;
};

/** Rewrites the address in place (no navigation, no server round trip); Next keeps `useSearchParams` in step. */
const writeTabToAddress = (key: SongTab) => {
  const url = new URL(window.location.href);
  if (key === 'chords') url.searchParams.delete('tab');
  else url.searchParams.set('tab', key);
  window.history.replaceState(null, '', url);
};

/**
 * Tabs of the song's main column. The chosen tab lives in the address (`?tab=lyrics`), so a link to "Lyrics" can
 * be sent to a student and a refresh keeps the tab. Chords is the default and has no parameter; a tab that is not
 * there for this viewer (no tablature, no Production for a student) falls back to it.
 */
export const SongDetailContentTabs = ({ chords, lyrics, tabs: tablature, production }: Props) => {
  const t = useTranslations('Songs');
  const d = useTranslations('Songs.detailPage');
  const searchParams = useSearchParams();
  const [requested, setRequested] = useState(searchParams.get('tab'));

  const bodies: Record<SongTab, ReactNode> = { chords, lyrics, tabs: tablature, production };
  const labels: Record<SongTab, string> = {
    chords: t('tabChordsStructure'),
    lyrics: t('tabLyrics'),
    tabs: t('tabTabs'),
    production: t('tabProductionShort'),
  };
  const available = SONG_TABS.filter((key) => key === 'chords' || key === 'lyrics' || bodies[key]);
  const active = available.find((key) => key === requested) ?? 'chords';

  const select = (key: SongTab) => {
    writeTabToAddress(key);
    setRequested(key);
  };

  return (
    <div className="min-w-0">
      <div role="tablist" aria-label={d('tabsLabel')} className="ui-tabs [scrollbar-width:none]">
        {available.map((key) => (
          <button
            key={key}
            type="button"
            role="tab"
            id={`song-tab-${key}`}
            aria-selected={active === key}
            aria-controls="song-tabpanel"
            onClick={() => select(key)}
            className={`ui-tab${active === key ? ' is-active' : ''} max-md:min-h-11`}
          >
            {labels[key]}
          </button>
        ))}
      </div>
      <div
        role="tabpanel"
        id="song-tabpanel"
        aria-labelledby={`song-tab-${active}`}
        className="flex flex-col gap-5"
      >
        {bodies[active]}
      </div>
    </div>
  );
};
