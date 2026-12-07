import { createAdminClient } from '@/lib/supabase/admin';
import { NextResponse } from 'next/server';
import { withApiAuth } from '@/lib/auth/withApiAuth';
import { logger } from '@/lib/logger';

interface LessonRow {
  scheduled_at: string;
}

export async function GET(request: Request) {
  return withApiAuth(request, { allowApiKey: true }, async ({ roles, profileId }) => {
    try {
      if (!roles.isAdmin && !roles.isTeacher) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }

      const adminClient = createAdminClient();

      // Fetch lessons from last 12 months
      const oneYearAgo = new Date();
      oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);

      // Service role (API keys have no session), so scope by hand: a teacher
      // gets their own lessons only, an admin all; deleted lessons never count.
      let lessonsQuery = adminClient
        .from('lessons')
        .select('scheduled_at')
        .is('deleted_at', null)
        .gte('scheduled_at', oneYearAgo.toISOString());
      if (!roles.isAdmin) lessonsQuery = lessonsQuery.eq('teacher_id', profileId);
      const { data: lessons, error: lessonsError } = await lessonsQuery.order('scheduled_at', {
        ascending: true,
      });

      if (lessonsError) {
        return NextResponse.json({ error: lessonsError.message }, { status: 500 });
      }

      // Group lessons by day
      const dailyCounts = new Map<string, number>();

      for (const lesson of lessons || []) {
        const day = (lesson as LessonRow).scheduled_at.split('T')[0];
        dailyCounts.set(day, (dailyCounts.get(day) || 0) + 1);
      }

      // Convert to array format for Nivo calendar
      const result = Array.from(dailyCounts.entries()).map(([day, value]) => ({
        day,
        value,
      }));

      return NextResponse.json(result);
    } catch (error) {
      logger.error('[DailyLessonStats] Error:', error);
      return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
  });
}
