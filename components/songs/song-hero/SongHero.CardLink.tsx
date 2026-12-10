import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import { Button } from '@/components/ui/button';

type Props = {
  songId: string;
  /** The main action of a student's header; staff get it as a secondary button. */ isPrimary?: boolean;
};

/**
 * "Song card" button of the song header: the card to play along with (SNG-17). Always shown to staff — the card
 * itself says when the recording has no analysis yet.
 */
export const SongHeroCardLink = async ({ songId, isPrimary = false }: Props) => {
  const t = await getTranslations('SongCard');
  return (
    <Button asChild variant={isPrimary ? 'default' : 'secondary'}>
      <Link href={`/dashboard/songs/${songId}/card`}>{t('heroLink')}</Link>
    </Button>
  );
};
