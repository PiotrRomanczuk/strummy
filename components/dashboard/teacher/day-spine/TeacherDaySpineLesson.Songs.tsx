import type { DayLesson } from '@/lib/services/teacher-dashboard-queries';

/**
 * The key + song chip of a day-spine block (design v2 `.key`): one chip for the
 * first song, truncated, so a long title never breaks the block.
 */
export const TeacherDaySpineLessonSongs = ({ songs }: { songs: DayLesson['songs'] }) => {
  const [song] = songs;
  if (!song) return null;

  return (
    <span
      title={song.title}
      className="hidden min-w-0 max-w-[40%] shrink truncate whitespace-nowrap rounded-[5px] bg-[var(--gold-tint)] px-1.5 py-0.5 font-[family-name:var(--mono)] text-[10.5px] font-semibold text-[var(--gold-ink)] sm:block"
    >
      {song.songKey ? `${song.songKey} · ` : ''}
      {song.title}
    </span>
  );
};
