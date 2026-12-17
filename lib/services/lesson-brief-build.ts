import type { BriefPractice, BriefSongProgress, LessonBrief } from '@/schemas/LessonBriefSchema';
import type {
  AssignmentRow,
  LessonRow,
  LessonSongRow,
  PracticeRow,
  ProgressRow,
  SongRow,
} from './lesson-brief-queries';

/** Without a previous lesson, practice is counted over this many days before the lesson. */
export const PRACTICE_FALLBACK_DAYS = 14;
const PROGRESS_LIMIT = 8;
const UNKNOWN_SONG = '(utwór usunięty)';

export type BriefRows = {
  student: { id: string; name: string | null };
  at: string;
  practiceSince: string;
  lesson: LessonRow | null;
  lessonSongs: LessonSongRow[];
  assignments: AssignmentRow[];
  practice: PracticeRow[];
  progress: ProgressRow[];
  privateNotes: string | null;
  songs: Map<string, SongRow>;
};

/** Where practice counting starts: the previous lesson, else a fixed window before `at`. */
export function practiceWindowStart(at: string, lesson: LessonRow | null): string {
  if (lesson) return lesson.scheduled_at;
  return new Date(new Date(at).getTime() - PRACTICE_FALLBACK_DAYS * 86_400_000).toISOString();
}

/** Every song id the rows refer to, for one title lookup. */
export function songIds(rows: Omit<BriefRows, 'songs'>): string[] {
  return [
    ...rows.lessonSongs.map((row) => row.song_id),
    ...rows.assignments.map((row) => row.song_id),
    ...rows.practice.map((row) => row.song_id),
    ...rows.progress.map((row) => row.song_id),
  ].filter((id): id is string => Boolean(id));
}

function practiceSummary(rows: BriefRows): BriefPractice {
  const bySong = new Map<string, { minutes: number; sessions: number; maxBpm: number | null }>();
  let minutes = 0;
  for (const row of rows.practice) {
    minutes += row.duration_minutes ?? 0;
    if (!row.song_id) continue;
    const entry = bySong.get(row.song_id) ?? { minutes: 0, sessions: 0, maxBpm: null };
    entry.minutes += row.duration_minutes ?? 0;
    entry.sessions += 1;
    if (row.bpm_practiced !== null && (entry.maxBpm === null || row.bpm_practiced > entry.maxBpm)) {
      entry.maxBpm = row.bpm_practiced;
    }
    bySong.set(row.song_id, entry);
  }
  const songs = [...bySong.entries()]
    .map(([id, entry]) => ({
      title: rows.songs.get(id)?.title ?? UNKNOWN_SONG,
      minutes: entry.minutes,
      sessions: entry.sessions,
      max_bpm: entry.maxBpm,
    }))
    .sort((a, b) => b.minutes - a.minutes);
  return { since: rows.practiceSince, sessions: rows.practice.length, minutes, songs };
}

/** The newest mark per song + part (rows arrive newest first). */
function latestProgress(rows: BriefRows): BriefSongProgress[] {
  const seen = new Set<string>();
  const latest: BriefSongProgress[] = [];
  for (const row of rows.progress) {
    const key = `${row.song_id}|${row.part_label ?? ''}`;
    if (seen.has(key)) continue;
    seen.add(key);
    latest.push({
      song_title: rows.songs.get(row.song_id)?.title ?? UNKNOWN_SONG,
      part_label: row.part_label,
      tempo_percent: row.tempo_percent,
      marked_at: row.marked_at,
    });
    if (latest.length === PROGRESS_LIMIT) break;
  }
  return latest;
}

export function buildBrief(rows: BriefRows): LessonBrief {
  const title = (id: string | null) => (id ? (rows.songs.get(id)?.title ?? UNKNOWN_SONG) : null);
  return {
    student: rows.student,
    at: rows.at,
    previous_lesson: rows.lesson && {
      ...rows.lesson,
      songs: rows.lessonSongs.map((row) => ({
        title: title(row.song_id) ?? UNKNOWN_SONG,
        author: rows.songs.get(row.song_id)?.author ?? null,
        status: row.status,
        notes: row.notes,
      })),
    },
    open_assignments: rows.assignments.map((row) => ({
      title: row.title,
      status: row.status,
      due_date: row.due_date,
      song_title: title(row.song_id),
    })),
    practice: practiceSummary(rows),
    song_progress: latestProgress(rows),
    private_notes: rows.privateNotes,
  };
}
