import { getTranslations } from 'next-intl/server';

import EmptyState from '@/components/shared/EmptyState';

type Props = { songId: string; isTeacher: boolean };

/**
 * No card to show (design v2 2b): the song's recording has no analysis yet (teacher, with the way back to the
 * song), or the card is not ready for a student (no action — there is nothing they can do).
 */
export const SongCardEmpty = async ({ songId, isTeacher }: Props) => {
  const t = await getTranslations('SongCard');
  return (
    <div data-testid="song-card-empty">
      <EmptyState
        variant="card"
        title={t(isTeacher ? 'noAnalysisTitle' : 'noCardTitle')}
        description={t(isTeacher ? 'noAnalysisBody' : 'noCardBody')}
        action={
          isTeacher ? { label: t('backToSong'), href: `/dashboard/songs/${songId}` } : undefined
        }
      />
    </div>
  );
};
