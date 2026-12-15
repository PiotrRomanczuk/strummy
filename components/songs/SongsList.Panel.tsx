import { getTranslations } from 'next-intl/server';

import { ListDetailPanel } from '@/components/shared/ListDetailPanel';
import type { Song } from '@/components/songs/types';
import type { SongsListFilters } from '@/lib/services/songs-list-queries';

import { SongsListPanelUsage } from './SongsList.Panel.Usage';
import { SongsListPanelHero } from './SongsList.Panel.Hero';
import { buildHref } from './songs-list.helpers';
import { WantToLearnButton } from './WantToLearnButton';

type Props = {
  song: Song;
  filters: SongsListFilters;
  untitledFallback: string;
  /** Student viewer only — mirrors the row's own action cell. */
  canPickToLearn: boolean;
  isInRepertoire: boolean;
};

/** Slide-in song detail — a lighter view of `SongDetail.tsx` for browsing without leaving the list. */
export const SongsListPanel = async ({
  song,
  filters,
  untitledFallback,
  canPickToLearn,
  isInRepertoire,
}: Props) => {
  const t = await getTranslations('Songs');
  const title = song.title || untitledFallback;

  return (
    <ListDetailPanel
      label={t('panelLabel', { title })}
      eyebrow={t('heroEyebrow')}
      fullPageHref={`/dashboard/songs/${song.id}`}
      closeHref={buildHref({ selected: undefined }, filters)}
      labels={{ openFullPage: t('openFullPage'), close: t('closePanel') }}
    >
      <SongsListPanelHero song={song} title={title} t={t} />

      {!canPickToLearn && <SongsListPanelUsage songId={song.id} />}

      {canPickToLearn && (
        <div className="mt-[18px]">
          <WantToLearnButton
            songId={song.id}
            initial={isInRepertoire ? { kind: 'added-locked' } : { kind: 'absent' }}
          />
        </div>
      )}
    </ListDetailPanel>
  );
};
