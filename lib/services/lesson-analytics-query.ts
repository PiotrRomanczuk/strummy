import type { TypedSupabaseClient } from '@/lib/supabase/typed-client';
import { shiftDay, studioDay, studioDayQueryStart } from '@/lib/utils/studio-day';

/** Whose lessons the numbers are about; an unset side is not filtered. */
export type LessonAnalyticsScope = {
  teacherId?: string;
  studentId?: string;
  dateFrom?: string;
  dateTo?: string;
};

const SELECT =
  'id, status, scheduled_at, duration_minutes, teacher_id, teacher:teacher_cards!lessons_teacher_id_fkey(email, full_name), lesson_songs(status, songs(level))';

/** The most one request returns. */
const PAGE = 1000;

const fetchPage = (supabase: TypedSupabaseClient, scope: LessonAnalyticsScope, from: number) => {
  let query = supabase.from('lessons').select(SELECT).is('deleted_at', null);
  if (scope.teacherId) query = query.eq('teacher_id', scope.teacherId);
  if (scope.studentId) query = query.eq('student_id', scope.studentId);
  // Up to two hours early (see `studioDayQueryStart`): the day is checked again below.
  if (scope.dateFrom) query = query.gte('scheduled_at', studioDayQueryStart(scope.dateFrom));
  if (scope.dateTo) query = query.lt('scheduled_at', `${shiftDay(scope.dateTo, 1)}T00:00:00Z`);
  return query.order('id').range(from, from + PAGE - 1);
};

/** Every lesson of the scope with its songs and teacher, read as the caller (RLS applies). */
export async function fetchAnalyticsLessons(
  supabase: TypedSupabaseClient,
  scope: LessonAnalyticsScope
) {
  const rows = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await fetchPage(supabase, scope, from);
    if (error) return { rows: null, error };
    rows.push(...data);
    if (data.length < PAGE) break;
  }
  const inRange = rows.filter((row) => {
    const day = studioDay(row.scheduled_at);
    return (!scope.dateFrom || day >= scope.dateFrom) && (!scope.dateTo || day <= scope.dateTo);
  });
  return { rows: inRange, error: null };
}

export type AnalyticsLesson = NonNullable<
  Awaited<ReturnType<typeof fetchAnalyticsLessons>>['rows']
>[number];
