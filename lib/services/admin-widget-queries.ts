import 'server-only';
import type { createClient } from '@/lib/supabase/server';

type Client = Awaited<ReturnType<typeof createClient>>;

const DAY_MS = 24 * 60 * 60 * 1000;
const dayFromNow = (days: number): string =>
  new Date(Date.now() + days * DAY_MS).toISOString().split('T')[0];

/** The name in a to-one embed, which the untyped client types as a list. */
const nameOf = (embed: unknown): string =>
  (embed as { full_name?: string | null } | null)?.full_name ?? 'Unknown';

/** A failed read must not pass for "nothing there". */
function unwrap<T extends { error: { code?: string } | null }>(what: string, result: T): T {
  if (result.error) throw new Error(`widget admin: ${what} failed (${result.error.code})`);
  return result;
}

const head = { count: 'exact', head: true } as const;

/** Platform-wide counts for the admin widget. */
export async function getWidgetAdminStats(supabase: Client) {
  const since = dayFromNow(-30);
  const results = await Promise.all([
    supabase.from('profiles').select('*', head),
    supabase.from('profiles').select('*', head).eq('is_teacher', true),
    supabase.from('profiles').select('*', head).eq('is_student', true),
    supabase.from('profiles').select('*', head).gte('created_at', since),
    supabase.from('lessons').select('*', head),
    supabase.from('lessons').select('*', head).gte('created_at', since),
    supabase.from('assignments').select('*', head).in('status', ['not_started', 'in_progress']),
    supabase.from('songs').select('*', head),
    supabase.from('api_keys').select('*', head).eq('is_active', true),
  ]);
  const [total, teachers, students, recentNew, lessons, recent, pending, songs, keys] = results.map(
    (result) => unwrap('count', result).count ?? 0
  );

  return {
    users: { total, teachers, students, recentNew },
    lessons: { total: lessons, recent30Days: recent },
    assignments: { pending },
    songs: { total: songs },
    apiKeys: { active: keys },
  };
}

/** The next ten lessons of the coming week. */
export async function getWidgetUpcomingLessons(supabase: Client) {
  const { data } = unwrap(
    'upcoming lessons',
    await supabase
      .from('lessons')
      .select(
        `id, scheduled_at,
         teacher:profiles!lessons_teacher_id_fkey(full_name),
         student:profiles!lessons_student_id_fkey(full_name)`
      )
      .gte('scheduled_at', dayFromNow(0))
      .lte('scheduled_at', dayFromNow(7))
      .is('deleted_at', null)
      .order('scheduled_at', { ascending: true })
      .limit(10)
  );

  return (data ?? []).map((lesson) => ({
    id: lesson.id,
    date: lesson.scheduled_at,
    teacher: nameOf(lesson.teacher),
    student: nameOf(lesson.student),
  }));
}

/** The five teachers with the most lessons added in the last 30 days. */
export async function getWidgetTopTeachers(supabase: Client) {
  const { data } = unwrap(
    'teacher activity',
    await supabase
      .from('lessons')
      .select('teacher_id, teacher:profiles!lessons_teacher_id_fkey(full_name)')
      .gte('created_at', dayFromNow(-30))
      .limit(1000)
  );

  const byTeacher = new Map<string, { name: string; lessons: number }>();
  for (const row of data ?? []) {
    const entry = byTeacher.get(row.teacher_id) ?? {
      name: nameOf(row.teacher),
      lessons: 0,
    };
    entry.lessons += 1;
    byTeacher.set(row.teacher_id, entry);
  }
  return [...byTeacher.values()].sort((a, b) => b.lessons - a.lessons).slice(0, 5);
}
