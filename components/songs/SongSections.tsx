import type { SongSection } from '@/components/songs/types';
import { SHOW_SONG_EXTRAS } from '@/lib/config/features';
import { getSongMap } from '@/lib/services/song-segments-queries';

import { SongSectionsCard } from './SongSections.Card';

type Props = {
  songId: string;
  sections: SongSection[];
  canEdit: boolean;
};

/**
 * The hand-written sections of a song. When there are none but song2logic's map of the recording is there, an
 * empty card under the map says nothing the map does not (#1242): the map card carries the "+ Add section"
 * button, so this renders nothing. With the extras hidden there is no map card, so this one stays.
 */
export const SongSections = async ({ songId, sections, canEdit }: Props) => {
  if (SHOW_SONG_EXTRAS && sections.length === 0 && (await getSongMap(songId))) return null;
  return <SongSectionsCard songId={songId} sections={sections} canEdit={canEdit} />;
};
