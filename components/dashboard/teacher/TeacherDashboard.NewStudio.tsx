import { getTranslations } from 'next-intl/server';

import EmptyState from '@/components/shared/EmptyState';

/**
 * A brand-new studio (design v2 1b): no lessons, students or songs. Three cards,
 * one action each, instead of the empty plan, roster and library.
 */
export const NewStudioCards = async () => {
  const t = await getTranslations('TeacherHome');
  return (
    <div className="grid gap-5 md:grid-cols-3" data-testid="new-studio">
      <EmptyState
        variant="card"
        title={t('nothingBooked')}
        description={t('emptyScheduleHint')}
        action={{ label: `+ ${t('newLesson')}`, href: '/dashboard/lessons/new' }}
      />
      <EmptyState
        variant="card"
        title={t('emptyStudioTitle')}
        description={t('emptyStudioHint')}
        action={{ label: `+ ${t('addStudent')}`, href: '/dashboard/users/new' }}
      />
      <EmptyState
        variant="card"
        title={t('emptyLibraryTitle')}
        description={t('emptyLibraryHint')}
        action={{ label: `+ ${t('addSong')}`, href: '/dashboard/songs/new' }}
      />
    </div>
  );
};
