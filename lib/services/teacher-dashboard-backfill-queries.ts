import { shadowInviteAddress } from '@/lib/auth/shadow-email';
import { createClient } from '@/lib/supabase/server';
import { logger } from '@/lib/logger';
import { computeHealth, latestOf } from '@/lib/services/student-health.helpers';
import { getClaimedStudentIds } from '@/lib/services/teacher-dashboard-accounts-queries';

export type AtRiskStudent = {
  studentId: string;
  name: string | null;
  email: string | null;
  lastPracticedAt: string | null;
  /** `null` = never practised. Deliberately not a large sentinel — a 999 used to
   *  reach the screen as the literal text "999d". */
  daysSincePractice: number | null;
};

export type OverdueAssignmentRow = {
  id: string;
  title: string;
  dueDate: string | null;
  studentName: string | null;
  studentEmail: string | null;
};

export type WeekDensityDay = {
  weekday: string;
  count: number;
  /** ISO date (YYYY-MM-DD) of this day in the current week. */
  date: string;
  isToday: boolean;
};

export type Utilization = {
  bookedHours: number;
  nominalHours: number;
  pct: number;
};

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Monday 00:00 of `now`'s week — the dashboard's week runs Mon–Sun. */
const startOfWeek = (now: Date): Date => {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
};

const dateKey = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

type PracticeRow = {
  id: string;
  full_name: string | null;
  email: string | null;
  invite_email: string | null;
  created_at: string;
  songs: { last_practiced_at: string | null }[];
  sessions: { created_at: string }[];
};

const NEWEST_PRACTICE =
  'id, full_name, email, invite_email, created_at, ' +
  'songs:student_repertoire!student_repertoire_student_id_fkey(last_practiced_at), ' +
  'sessions:practice_sessions!practice_sessions_student_id_fkey(created_at)';

/**
 * One row per student: the newest practice among their songs, and the newest
 * session they logged, which need not name a song. The database picks the
 * newest, so a long list cut at the API's 1000 rows cannot hide it.
 */
const newestPractice = async (studentIds: string[]) => {
  const supabase = await createClient();
  return supabase
    .from('profiles')
    .select(NEWEST_PRACTICE)
    .in('id', studentIds)
    .order('last_practiced_at', {
      referencedTable: 'songs',
      ascending: false,
      nullsFirst: false,
    })
    .limit(1, { referencedTable: 'songs' })
    .order('created_at', { referencedTable: 'sessions', ascending: false })
    .limit(1, { referencedTable: 'sessions' });
};

/** Needs attention = watch or at-risk tier of the one model every screen uses (`computeHealth`). */
const attentionRow = (row: PracticeRow, now: Date): AtRiskStudent | null => {
  const [song, session] = [row.songs[0], row.sessions[0]];
  // Nothing to practise yet: no song and no session.
  if (!song && !session) return null;
  const latest = latestOf(song?.last_practiced_at, session?.created_at);
  const health = computeHealth(latest, now, row.created_at);
  if (health.status === 'on_track') return null;
  return {
    studentId: row.id,
    name: row.full_name,
    email: shadowInviteAddress(row),
    lastPracticedAt: latest,
    daysSincePractice: health.daysSincePractice,
  };
};

export async function getAtRiskStudents(
  teacherId: string,
  now: Date,
  limit = 5
): Promise<AtRiskStudent[]> {
  const studentIds = await getClaimedStudentIds(teacherId, now);
  if (studentIds.length === 0) return [];

  const { data, error } = await newestPractice(studentIds);
  if (error) {
    logger.warn('[teacher-dashboard-backfill] at-risk error', { error: error.message });
    return [];
  }
  return (
    ((data ?? []) as unknown as PracticeRow[])
      .map((row) => attentionRow(row, now))
      .filter((row) => row !== null)
      // Never practised sorts worst, then longest gap first.
      .sort((a, b) => (b.daysSincePractice ?? Infinity) - (a.daysSincePractice ?? Infinity))
      .slice(0, limit)
  );
}

export async function getWeekDensity(teacherId: string, now: Date): Promise<WeekDensityDay[]> {
  const supabase = await createClient();
  const start = startOfWeek(now);
  const end = new Date(start);
  end.setDate(end.getDate() + 7);

  const { data, error } = await supabase
    .from('lessons')
    .select('scheduled_at, status')
    .eq('teacher_id', teacherId)
    .is('deleted_at', null)
    .gte('scheduled_at', start.toISOString())
    .lt('scheduled_at', end.toISOString());

  // Seven days from the week's start, in order, each with its date — the
  // dashboard renders them as dated tiles with today highlighted.
  const todayKey = now.toDateString();
  const counts: WeekDensityDay[] = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return {
      weekday: DAY_NAMES[d.getDay()],
      count: 0,
      date: dateKey(d),
      isToday: d.toDateString() === todayKey,
    };
  });
  if (error) {
    logger.warn('[teacher-dashboard-backfill] week density error', { error: error.message });
    return counts;
  }
  // A cancelled lesson is not teaching time, as in "this week vs last".
  for (const row of (data ?? []).filter((l) => l.status !== 'CANCELLED')) {
    const date = dateKey(new Date(row.scheduled_at as string));
    const day = counts.find((d) => d.date === date);
    if (day) day.count += 1;
  }
  return counts;
}

const NOMINAL_HOURS_PER_DAY = 8;
const DEFAULT_LESSON_MINUTES = 45;

export const calcUtilization = (density: WeekDensityDay[]): Utilization => {
  const totalLessons = density.reduce((s, d) => s + d.count, 0);
  const bookedHours = (totalLessons * DEFAULT_LESSON_MINUTES) / 60;
  // Both operands are module constants, so this is always a positive number —
  // no divide-by-zero guard needed.
  const nominalHours = NOMINAL_HOURS_PER_DAY * 5;
  return {
    bookedHours,
    nominalHours,
    pct: Math.round((bookedHours / nominalHours) * 100),
  };
};

/** Open assignments past their due date — the teacher's follow-up list. */
export async function getOverdueAssignments(
  teacherId: string,
  now: Date,
  limit = 4
): Promise<OverdueAssignmentRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('assignments')
    .select(
      'id, title, due_date, student:profiles!assignments_student_id_fkey(full_name, email, invite_email)'
    )
    .eq('teacher_id', teacherId)
    // 'overdue' should never be persisted (derived at read time), but legacy
    // rows exist with it — they are open work all the same.
    .in('status', ['not_started', 'in_progress', 'overdue'])
    .not('due_date', 'is', null)
    .lt('due_date', now.toISOString())
    .is('deleted_at', null)
    .order('due_date', { ascending: true })
    .limit(limit);

  if (error) {
    logger.warn('[teacher-dashboard] overdue assignments error', { error: error.message });
    return [];
  }

  return (data ?? []).map((row) => {
    const student = Array.isArray(row.student) ? row.student[0] : row.student;
    return {
      id: row.id as string,
      title: row.title as string,
      dueDate: (row.due_date as string) ?? null,
      studentName: (student?.full_name as string) ?? null,
      studentEmail: student ? shadowInviteAddress(student) : null,
    };
  });
}
