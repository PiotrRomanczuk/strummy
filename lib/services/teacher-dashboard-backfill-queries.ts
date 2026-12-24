import { getTeacherStudentIds } from '@/lib/access/teacher-student-check';
import { shadowInviteAddress } from '@/lib/auth/shadow-email';
import { createClient } from '@/lib/supabase/server';
import { logger } from '@/lib/logger';
import { practiceTier } from '@/lib/services/student-health.helpers';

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

export async function getAtRiskStudents(
  teacherId: string,
  now: Date,
  limit = 5
): Promise<AtRiskStudent[]> {
  const supabase = await createClient();
  const studentIds = await getTeacherStudentIds(supabase, teacherId);
  if (studentIds.length === 0) return [];

  const { data, error } = await supabase
    .from('student_repertoire')
    .select('student_id, last_practiced_at, profiles:student_id(full_name, email, invite_email)')
    .in('student_id', studentIds)
    .order('last_practiced_at', { ascending: true, nullsFirst: true });

  if (error) {
    logger.warn('[teacher-dashboard-backfill] at-risk error', { error: error.message });
    return [];
  }

  const byStudent = new Map<
    string,
    { name: string | null; email: string | null; latest: string | null }
  >();
  for (const row of data ?? []) {
    const sid = row.student_id as string;
    const profile = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
    const latest = (row.last_practiced_at as string) ?? null;
    const existing = byStudent.get(sid);
    if (!existing) {
      byStudent.set(sid, {
        name: (profile?.full_name as string) ?? null,
        email: profile ? shadowInviteAddress(profile) : null,
        latest,
      });
    } else if (latest && (!existing.latest || new Date(latest) > new Date(existing.latest))) {
      existing.latest = latest;
    }
  }

  const rows: AtRiskStudent[] = [];
  for (const [studentId, info] of byStudent) {
    const daysSince = info.latest
      ? Math.floor((now.getTime() - new Date(info.latest).getTime()) / 86_400_000)
      : null;
    // Needs attention = watch or at-risk tier; never practised always qualifies.
    if (practiceTier(daysSince) === 'on_track') continue;
    rows.push({
      studentId,
      name: info.name,
      email: info.email,
      lastPracticedAt: info.latest,
      daysSincePractice: daysSince,
    });
  }
  // Never practised sorts worst, then longest gap first.
  rows.sort((a, b) => (b.daysSincePractice ?? Infinity) - (a.daysSincePractice ?? Infinity));
  return rows.slice(0, limit);
}

export async function getWeekDensity(teacherId: string, now: Date): Promise<WeekDensityDay[]> {
  const supabase = await createClient();
  const start = startOfWeek(now);
  const end = new Date(start);
  end.setDate(end.getDate() + 7);

  const { data, error } = await supabase
    .from('lessons')
    .select('scheduled_at')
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
      date: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
      isToday: d.toDateString() === todayKey,
    };
  });
  if (error) {
    logger.warn('[teacher-dashboard-backfill] week density error', { error: error.message });
    return counts;
  }
  for (const row of data ?? []) {
    const idx = Math.floor((Date.parse(row.scheduled_at as string) - start.getTime()) / 86_400_000);
    if (counts[idx]) counts[idx].count += 1;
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
