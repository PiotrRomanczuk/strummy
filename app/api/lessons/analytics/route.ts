import { NextRequest, NextResponse } from 'next/server';

import {
  apiErrorResponse,
  dbErrorResponse,
  validationErrorResponse,
} from '@/lib/api/error-response';
import { apiReadClient } from '@/lib/auth/api-read-client';
import { withApiAuth, type ApiAuthedHandler } from '@/lib/auth/withApiAuth';
import { createLogger } from '@/lib/logger';
import { summariseLessonAnalytics } from '@/lib/services/lesson-analytics';
import { fetchAnalyticsLessons } from '@/lib/services/lesson-analytics-query';
import { LessonAnalyticsQuerySchema } from '@/schemas/LessonAnalyticsSchema';

const log = createLogger('LessonAnalytics');

const answer = async (request: NextRequest, authed: Parameters<ApiAuthedHandler>[0]) => {
  const { profileId, roles } = authed;
  const params = Object.fromEntries(new URL(request.url).searchParams);
  const parsed = LessonAnalyticsQuerySchema.safeParse(params);
  if (!parsed.success) return validationErrorResponse(parsed.error);
  const query = parsed.data;

  let scope = query;
  if (!roles.isAdmin) {
    if (roles.isTeacher) scope = { ...query, teacherId: profileId };
    else if (roles.isStudent) scope = { ...query, teacherId: undefined, studentId: profileId };
    else return apiErrorResponse('Forbidden', 403);
  }

  const { supabase } = await apiReadClient(authed, request);
  const { rows, error } = await fetchAnalyticsLessons(supabase, scope);
  if (error) return dbErrorResponse(error, 'Lesson analytics query failed');

  return NextResponse.json({
    ...summariseLessonAnalytics(rows),
    filters: {
      teacherId: query.teacherId ?? null,
      studentId: query.studentId ?? null,
      period: query.period,
      dateFrom: query.dateFrom ?? null,
      dateTo: query.dateTo ?? null,
    },
  });
};

/**
 * Lesson analytics. An admin sees every lesson and may narrow by `teacherId` /
 * `studentId`; a teacher sees their own lessons, a student the ones they attend.
 */
export async function GET(request: NextRequest) {
  return withApiAuth(request, async (authed) => {
    try {
      return await answer(request, authed);
    } catch (error) {
      log.error('Lesson analytics failed', error);
      return apiErrorResponse('Internal server error', 500);
    }
  });
}
