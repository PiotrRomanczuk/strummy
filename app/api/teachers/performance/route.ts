import { NextRequest, NextResponse } from 'next/server';
import { withApiAuth, type ApiAuthed } from '@/lib/auth/withApiAuth';
import { createClient } from '@/lib/supabase/server';
import {
  formatTeacherMetrics,
  generate12MonthTrends,
  type TeacherPerformanceMetrics,
  type TeacherLessonTrend,
} from '@/lib/services/teacher-performance';
import { createLogger } from '@/lib/logger';

const log = createLogger('teacher-performance');

/**
 * GET /api/teachers/performance
 * Returns teacher performance metrics and trends
 * - Teachers: see own performance data
 * - Admins: see all teachers or specific teacher (query param: teacherId)
 */
export async function GET(request: NextRequest) {
  return withApiAuth(request, { requiredRole: ['admin', 'teacher'] }, async (authed) => {
    try {
      // mv_teacher_performance / v_teacher_lesson_trends key on profiles.id.
      const teacherId = request.nextUrl.searchParams.get('teacherId') ?? authed.profileId;
      if (!isAllowed(authed, teacherId)) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      return await readPerformance(teacherId);
    } catch (error) {
      log.error('Performance read failed', error);
      return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
  });
}

/** An admin may read any teacher's numbers; a teacher only their own. */
const isAllowed = (authed: ApiAuthed, teacherId: string): boolean =>
  authed.roles.isAdmin || teacherId === authed.profileId;

async function readPerformance(teacherId: string) {
  const supabase = await createClient();

  const { data: metricsData, error: metricsError } = await supabase
    .from('mv_teacher_performance')
    .select('*')
    .eq('teacher_id', teacherId)
    .single();

  if (metricsError) {
    log.error('Metrics read failed', undefined, { code: metricsError.code });
    return NextResponse.json({ error: 'Failed to fetch performance metrics' }, { status: 500 });
  }

  const { data: trendsData, error: trendsError } = await supabase
    .from('v_teacher_lesson_trends')
    .select('*')
    .eq('teacher_id', teacherId)
    .order('month', { ascending: true });

  if (trendsError) {
    log.error('Trends read failed', undefined, { code: trendsError.code });
    return NextResponse.json({ error: 'Failed to fetch lesson trends' }, { status: 500 });
  }

  // Metrics with nulls handled, and 12 months of trends with the gaps as zeros.
  const metrics: TeacherPerformanceMetrics = formatTeacherMetrics(
    metricsData as Partial<TeacherPerformanceMetrics>
  );
  const trends: TeacherLessonTrend[] = generate12MonthTrends(trendsData as TeacherLessonTrend[]);

  return NextResponse.json({ metrics, trends });
}
