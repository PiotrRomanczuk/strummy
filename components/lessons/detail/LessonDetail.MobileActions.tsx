import type { SongOption } from '@/lib/services/lesson-form-data';

import { LessonAddSong } from './LessonDetail.AddSong';

/** Sticky bar above the bottom navigation (staff): "+ Song". */
export const MobileActions = ({
  lessonId,
  currentSongIds,
  library,
}: {
  lessonId: string;
  currentSongIds: string[];
  library: SongOption[];
}) => {
  if (library.length === 0) return null;

  return (
    <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-40 -mx-4 flex border-t border-[var(--rule)] bg-[var(--ivory)] px-4 py-2.5">
      <LessonAddSong
        lessonId={lessonId}
        currentIds={currentSongIds}
        library={library}
        className="ui-tap flex-1 cursor-pointer gap-1.5 rounded-lg border border-[var(--rule)] bg-[var(--card)] px-4 text-sm font-medium text-[var(--ink-2)] disabled:cursor-wait disabled:opacity-60"
      />
    </div>
  );
};
