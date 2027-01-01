import { participantFilter } from '@/lib/supabase/filter-pattern';
import { NextRequest, NextResponse } from 'next/server';
import { apiReadClient } from '@/lib/auth/api-read-client';
import { withApiAuth } from '@/lib/auth/withApiAuth';
import { createLogger } from '@/lib/logger';

const log = createLogger('SongLessonsAPI');

/**
 * GET /api/song/[id]/lessons
 * Get all lessons that use this song
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return withApiAuth(request, { allowApiKey: true }, async (authed) => {
    try {
      const { id: songId } = await params;
      // API key: service client limited to the lessons its owner takes part in.
      const { supabase, ownerScope } = await apiReadClient(authed, request);
      const own = ownerScope ? participantFilter(ownerScope) : null;
      if (ownerScope && !own) return NextResponse.json({ lessons: [] });

      // Fetch lesson_songs with lesson and profile details
      let query = supabase
        .from('lesson_songs')
        .select(
          `
        id,
        status,
        lessons (
          id,
          lesson_teacher_number,
          scheduled_at,
          status,
          student_id,
          teacher_id,
          student:profiles!lessons_student_id_fkey(id, full_name, email),
          teacher:teacher_cards!lessons_teacher_id_fkey(id, full_name, email)
        )
      `
        )
        .eq('song_id', songId)
        .is('lessons.deleted_at', null)
        .order('created_at', { ascending: false });
      // A lesson left out here comes back as null and is dropped below.
      if (own) query = query.or(own, { referencedTable: 'lessons' });
      const { data: lessonSongs, error } = await query;

      if (error) {
        log.error('Error fetching song lessons', { error });
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      // Transform the data to match the expected format
      const transformedLessons =
        lessonSongs
          ?.map((ls) => {
            const lesson = Array.isArray(ls.lessons) ? ls.lessons[0] : ls.lessons;
            if (!lesson) return null;

            return {
              id: lesson.id,
              lesson_teacher_number: lesson.lesson_teacher_number,
              scheduled_at: lesson.scheduled_at,
              lesson_status: lesson.status,
              song_status: ls.status,
              student_id: lesson.student_id,
              teacher_id: lesson.teacher_id,
              student: lesson.student,
              teacher: lesson.teacher,
            };
          })
          .filter((item) => item !== null) || [];

      return NextResponse.json({ lessons: transformedLessons });
    } catch (error) {
      log.error('Error in song lessons API', { error });
      return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
  });
}
