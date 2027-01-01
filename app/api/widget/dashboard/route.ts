/**
 * Widget Dashboard API Endpoint
 * Provides data for iOS Scriptable widget with API key authentication
 */
import { NextRequest, NextResponse } from 'next/server';
import { withApiAuth } from '@/lib/auth/withApiAuth';
import { apiReadClient } from '@/lib/auth/api-read-client';
import { logger } from '@/lib/logger';

export async function GET(request: NextRequest) {
  return withApiAuth(request, { allowApiKey: true }, async (authed) => {
    const { profileId, roles } = authed;
    try {
      // The widget is called with an API key (no session); every query below
      // is limited to profileId explicitly, so the service client is safe and
      // is what makes the widget see anything at all (#3735).
      const { supabase } = await apiReadClient(authed, request);

      // Roles are already resolved (RLS-safe) by withApiAuth via
      // loadAuthedProfile — no need to re-query profiles for them. We still
      // need full_name for display, looked up by the correct profiles.id.
      const { data: userProfile } = await supabase
        .from('profiles')
        .select('full_name')
        .eq('id', profileId)
        .single();

      const isTeacher = roles.isTeacher;
      const isStudent = roles.isStudent;

      // Fetch upcoming lessons (next 7 days)
      const today = new Date().toISOString().split('T')[0];
      const nextWeek = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

      let lessons: unknown[] = [];
      if (isTeacher) {
        // Teacher: show lessons they're teaching
        const { data } = await supabase
          .from('lessons')
          .select(
            `
            id,
            scheduled_at,
            notes,
            student:profiles!lessons_student_id_fkey(full_name)
          `
          )
          .eq('teacher_id', profileId)
          .gte('scheduled_at', today)
          .lte('scheduled_at', nextWeek)
          .order('scheduled_at', { ascending: true })
          .limit(5);
        lessons = data || [];
      } else if (isStudent) {
        // Student: show their assigned lessons
        const { data } = await supabase
          .from('lessons')
          .select(
            `
            id,
            scheduled_at,
            notes,
            teacher:teacher_cards!lessons_teacher_id_fkey(full_name)
          `
          )
          .eq('student_id', profileId)
          .gte('scheduled_at', today)
          .lte('scheduled_at', nextWeek)
          .order('scheduled_at', { ascending: true })
          .limit(5);
        lessons = data || [];
      }

      // Fetch pending assignments (for students)
      let assignments: unknown[] = [];
      if (isStudent) {
        const { data, error } = await supabase
          .from('assignments')
          .select(
            `
            id,
            due_date,
            status,
            song:songs(title, author)
          `
          )
          .eq('student_id', profileId)
          .in('status', ['not_started', 'in_progress'])
          .order('due_date', { ascending: true })
          .limit(5);
        if (error) throw new Error(`widget homework read failed (${error.code})`);
        assignments = data || [];
      }

      // Format response for widget
      return NextResponse.json({
        user: {
          name: userProfile?.full_name || 'User',
          role: isTeacher ? 'teacher' : isStudent ? 'student' : 'user',
        },
        lessons: (lessons as Record<string, unknown>[]).map((lesson) => ({
          id: lesson.id,
          date: lesson.scheduled_at,
          notes: lesson.notes,
          with:
            isTeacher && lesson.student
              ? (lesson.student as { full_name: string }).full_name
              : isStudent && lesson.teacher
                ? (lesson.teacher as { full_name: string }).full_name
                : null,
        })),
        assignments: (assignments as Record<string, unknown>[]).map((assignment) => ({
          id: assignment.id,
          dueDate: assignment.due_date,
          status: assignment.status,
          song: assignment.song
            ? [
                (assignment.song as { title: string; author: string | null }).title,
                (assignment.song as { title: string; author: string | null }).author,
              ]
                .filter(Boolean)
                .join(' - ')
            : 'Unknown',
        })),
        lastUpdated: new Date().toISOString(),
      });
    } catch (error) {
      logger.error('Widget dashboard error:', error);
      return NextResponse.json({ error: 'Failed to fetch widget data.' }, { status: 500 });
    }
  });
}
