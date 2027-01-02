'use client';

import { useState, type ReactNode } from 'react';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

export const SONG_TABS = ['chords', 'lyrics', 'tabs', 'production'] as const;
export type SongTab = (typeof SONG_TABS)[number];

type Props = {
  chords: ReactNode;
  /** Omitted for an exercise without words, so no empty tab shows. */
  lyrics?: ReactNode;
  /** Tablature; omitted when the song has none, so no empty tab shows. */
  tabs?: ReactNode;
  /** Staff-only content-production tab; omitted for students. */
  production?: ReactNode;
  /** The tab the page opens on when the address names none. */
  defaultTab?: SongTab;
};

/** Rewrites the address in place (no navigation, no server round trip); Next keeps `useSearchParams` in step. */
const writeTabToAddress = (key: SongTab, defaultTab: SongTab) => {
  const url = new URL(window.location.href);
  if (key === defaultTab) url.searchParams.delete('tab');
  else url.searchParams.set('tab', key);
  window.history.replaceState(null, '', url);
};

/**
 * Tabs of the song's main column. The chosen tab lives in the address (`?tab=lyrics`), so a link to "Lyrics" can
 * be sent to a student and a refresh keeps the tab. The default (chords, for an exercise its tablature) has no
 * parameter; a tab that is not there for this viewer (no tablature, no Production for a student) falls back to it.
 */
export const SongDetailContentTabs = ({
  chords,
  lyrics,
  tabs: tablature,
  production,
  defaultTab = 'chords',
}: Props) => {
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
  const available = SONG_TABS.filter((key) => bodies[key]);
  const active = available.find((key) => key === requested) ?? defaultTab;

  const select = (key: SongTab) => {
    writeTabToAddress(key, defaultTab);
    setRequested(key);
  };

  return (
    <Tabs value={active} onValueChange={(key) => select(key as SongTab)}>
      <TabsList aria-label={d('tabsLabel')}>
        {available.map((key) => (
          <TabsTrigger key={key} value={key}>
            {labels[key]}
          </TabsTrigger>
        ))}
      </TabsList>
      {available.map((key) => (
        <TabsContent key={key} value={key} className="flex flex-col gap-5">
          {bodies[key]}
        </TabsContent>
      ))}
    </Tabs>
  );
};
