'use client';

import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';

import { useDuplicateSong } from './SongHero.useDuplicateSong';

/** For a teacher on a song someone else added: an own copy, which they can edit. */
export const SongHeroCopyButton = ({ songId }: { songId: string }) => {
  const d = useTranslations('Songs.detailPage');
  const { isDuplicating, duplicate } = useDuplicateSong(songId);
  return (
    <Button disabled={isDuplicating} onClick={duplicate} data-testid="song-copy-button">
      {d('makeCopy')}
    </Button>
  );
};
