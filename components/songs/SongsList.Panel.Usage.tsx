import { getSongLearners, getSongUsageStats } from '@/lib/services/song-detail-queries';

import { LearnersCard, UsageCard } from './SongSidebar';

/**
 * Usage and learners of one song: staff-only data. A student's panel never
 * renders this, so it is not even fetched for them.
 */
export const SongsListPanelUsage = async ({ songId }: { songId: string }) => {
  const [usage, learners] = await Promise.all([getSongUsageStats(songId), getSongLearners(songId)]);
  return (
    <div className="flex flex-col gap-4">
      <UsageCard stats={usage} />
      <LearnersCard learners={learners} />
    </div>
  );
};
