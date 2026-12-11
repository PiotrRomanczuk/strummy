import { getTranslations } from 'next-intl/server';

import EmptyState from '@/components/shared/EmptyState';

/** `notFound()` of the song page: a missing id, or a song the viewer may not see. */
export default async function SongNotFound() {
  const d = await getTranslations('Songs.detailPage');
  return (
    <div className="px-4 pt-10 md:px-8">
      <EmptyState
        variant="card"
        title={d('notFoundTitle')}
        description={d('notFoundBody')}
        action={{ label: d('notFoundBack'), href: '/dashboard/songs' }}
      />
    </div>
  );
}
