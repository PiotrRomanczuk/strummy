import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import { Button } from '@/components/ui/button';

type Props = { songId: string };

/** The primary "Edit" action of the song header (staff only). */
export const SongHeroEditLink = async ({ songId }: Props) => {
  const t = await getTranslations('Songs');
  return (
    <Button asChild>
      <Link href={`/dashboard/songs/${songId}/edit`} aria-label={t('editSongLink')}>
        {t('editShort')}
      </Link>
    </Button>
  );
};
