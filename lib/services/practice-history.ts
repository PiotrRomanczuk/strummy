import { createClient } from '@/lib/supabase/server';
import { createLogger } from '@/lib/logger';

const log = createLogger('practice-history');

/** How many sessions the history lists; the totals count all of them. */
export const PRACTICE_HISTORY_LIMIT = 50;

export interface PracticeSessionWithSong {
  id: string;
  song_id: string | null;
  song: { id: string; title: string; author: string | null } | null;
  duration_minutes: number;
  bpm_practiced: number | null;
  notes: string | null;
  created_at: string;
  /** True only when the session was logged today (same-day undo eligible). */
  canUndo: boolean;
}

/** Every session of the student, not only the listed ones (#2897). */
export interface PracticeTotals {
  sessionCount: number;
  totalMinutes: number;
}

export interface PracticeHistory {
  sessions: PracticeSessionWithSong[];
  totals: PracticeTotals;
}

type SongRef = { id: string; title: string; author: string | null };
type PracticeSessionRow = Omit<PracticeSessionWithSong, 'song' | 'canUndo'> & {
  song: SongRef | SongRef[] | null;
};

const STUDIO_DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Warsaw' });

/**
 * The same rule as the database's (`practice_sessions_delete_own_today`): the
 * day on the studio's clock, whatever zone this process runs in. Otherwise the
 * page offers an undo that is refused, or hides one that would work.
 */
export function isLoggedToday(createdAt: string, now = new Date()): boolean {
  return STUDIO_DAY.format(new Date(createdAt)) === STUDIO_DAY.format(now);
}

export function sessionFromRow(row: PracticeSessionRow): PracticeSessionWithSong {
  const song = Array.isArray(row.song) ? (row.song[0] ?? null) : row.song;
  return {
    id: row.id,
    song_id: row.song_id,
    song: song ?? null,
    duration_minutes: row.duration_minutes,
    bpm_practiced: row.bpm_practiced,
    notes: row.notes,
    created_at: row.created_at,
    canUndo: isLoggedToday(row.created_at),
  };
}

/** All sessions a student ever logged, with or without a song, under the caller's RLS. Null when it cannot be read. */
export async function readPracticeTotals(studentId: string): Promise<PracticeTotals | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .rpc('practice_session_totals', { p_student_id: studentId })
    .single<{ session_count: number; total_minutes: number }>();
  if (error) {
    log.error('Failed to read practice totals', { code: error.code });
    return null;
  }
  return { sessionCount: data?.session_count ?? 0, totalMinutes: data?.total_minutes ?? 0 };
}

/**
 * The latest sessions of one student and the totals of all of them, under the caller's RLS (a teacher of another
 * student reads none and counts zero). Null when either query fails: the caller reports a load error, not an empty
 * history. Logs the error code only — notes are the student's own words.
 */
export async function readPracticeHistory(studentId: string): Promise<PracticeHistory | null> {
  const supabase = await createClient();
  const [list, totals] = await Promise.all([
    supabase
      .from('practice_sessions')
      .select(
        'id, song_id, duration_minutes, bpm_practiced, notes, created_at, song:songs(id, title, author)'
      )
      .eq('student_id', studentId)
      .order('created_at', { ascending: false })
      .limit(PRACTICE_HISTORY_LIMIT),
    readPracticeTotals(studentId),
  ]);

  if (list.error) log.error('Failed to read practice history', { code: list.error.code });
  if (list.error || !totals) return null;
  return {
    sessions: (list.data as unknown as PracticeSessionRow[]).map(sessionFromRow),
    totals,
  };
}
