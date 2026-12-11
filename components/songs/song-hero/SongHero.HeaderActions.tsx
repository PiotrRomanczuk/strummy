'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { ChevronDown } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

import { useDuplicateSong } from './SongHero.useDuplicateSong';
import { SongHeroDeleteDialog } from './SongHero.DeleteDialog';
import { SongOfTheWeekAdmin } from '../SongOfTheWeekAdmin';

type Props = {
  songId: string;
  songTitle: string;
  studentCount?: number;
  /** Admin only: setSongOfTheWeek and its RLS refuse teachers. */
  canSetSongOfTheWeek?: boolean;
};

/** Staff-only "More" menu of the song header: the rare actions — duplicate, song of the week, delete. */
export const SongHeroHeaderActions = ({
  songId,
  songTitle,
  studentCount,
  canSetSongOfTheWeek = false,
}: Props) => {
  const t = useTranslations('Songs');
  const d = useTranslations('Songs.detailPage');
  const [isWeekOpen, setIsWeekOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  const { isDuplicating, duplicate } = useDuplicateSong(songId);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="secondary" data-testid="song-more-menu">
            {d('more')} <ChevronDown aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuItem
            data-testid="duplicate-song-button"
            disabled={isDuplicating}
            onSelect={duplicate}
          >
            {t('duplicateShort')}
          </DropdownMenuItem>
          {canSetSongOfTheWeek && (
            <DropdownMenuItem onSelect={() => setIsWeekOpen(true)}>
              {t('setSongOfTheWeek')}
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            data-testid="song-delete-button"
            onSelect={() => setIsDeleteOpen(true)}
          >
            {t('deleteSongLink')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {canSetSongOfTheWeek && (
        <SongOfTheWeekAdmin songId={songId} open={isWeekOpen} onOpenChange={setIsWeekOpen} />
      )}
      <SongHeroDeleteDialog
        songId={songId}
        songTitle={songTitle}
        studentCount={studentCount}
        open={isDeleteOpen}
        onOpenChange={setIsDeleteOpen}
      />
    </>
  );
};
