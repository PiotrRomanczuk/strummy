import type { SupabaseClient } from '@supabase/supabase-js';

import type { SummaryPromptInput } from '@/lib/ai/agents/post-lesson-summary-prompt';

/** What a lesson holds for its summary: names, songs, notes, homework and the next date. */

export type SummaryLesson = {
  id: string;
  student_id: string;
  teacher_id: string | null;
  scheduled_at: string;
  title: string | null;
  notes: string | null;
};
type SongRow = {
  status: string | null;
  notes: string | null;
  songs: { title: string; author: string | null } | null;
};

export async function loadSummaryLesson(
  supabase: SupabaseClient,
  lessonId: string
): Promise<SummaryLesson | null> {
  const { data } = await supabase
    .from('lessons')
    .select('id, student_id, teacher_id, scheduled_at, title, notes')
    .eq('id', lessonId)
    .is('deleted_at', null)
    .maybeSingle();
  return (data as SummaryLesson | null) ?? null;
}

async function loadFirstName(supabase: SupabaseClient, profileId: string | null) {
  if (!profileId) return null;
  const { data } = await supabase
    .from('profiles')
    .select('first_name, full_name')
    .eq('id', profileId)
    .maybeSingle();
  return (data?.first_name || data?.full_name?.split(' ')[0] || null) as string | null;
}

async function loadNextLessonDate(supabase: SupabaseClient, lesson: SummaryLesson) {
  const { data } = await supabase
    .from('lessons')
    .select('scheduled_at')
    .eq('student_id', lesson.student_id)
    .is('deleted_at', null)
    .neq('status', 'CANCELLED')
    .gt('scheduled_at', lesson.scheduled_at)
    .order('scheduled_at', { ascending: true })
    .limit(1)
    .maybeSingle();
  return (data?.scheduled_at as string | undefined) ?? null;
}

export async function loadSummaryInput(
  supabase: SupabaseClient,
  lesson: SummaryLesson
): Promise<SummaryPromptInput> {
  const [studentFirstName, teacherFirstName, songs, homework, nextLessonDate] = await Promise.all([
    loadFirstName(supabase, lesson.student_id),
    loadFirstName(supabase, lesson.teacher_id),
    supabase
      .from('lesson_songs')
      .select('status, notes, songs(title, author)')
      .eq('lesson_id', lesson.id),
    supabase
      .from('assignments')
      .select('title, checklist')
      .eq('lesson_id', lesson.id)
      .is('deleted_at', null)
      .limit(1)
      .maybeSingle(),
    loadNextLessonDate(supabase, lesson),
  ]);
  const checklist = (homework.data?.checklist as { text?: string }[] | null) ?? [];
  return {
    studentFirstName: studentFirstName ?? 'uczniu',
    teacherFirstName,
    lessonDate: lesson.scheduled_at,
    songs: ((songs.data ?? []) as unknown as SongRow[])
      .filter((r) => r.songs)
      .map((r) => ({
        title: r.songs!.title,
        artist: r.songs!.author,
        status: r.status,
        notes: r.notes,
      })),
    teacherNotes: lesson.notes,
    homework: homework.data
      ? {
          title: homework.data.title as string,
          checklist: checklist.map((c) => c.text ?? '').filter(Boolean),
        }
      : null,
    nextLessonDate,
  };
}
