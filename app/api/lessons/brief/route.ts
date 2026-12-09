import { NextResponse } from 'next/server';

import { withApiAuth } from '@/lib/auth/withApiAuth';
import { createLogger } from '@/lib/logger';
import { getLessonBrief } from '@/lib/services/lesson-brief';
import { createAdminClient } from '@/lib/supabase/admin';
import { LessonBriefQuerySchema } from '@/schemas/LessonBriefSchema';

const log = createLogger('api:lessons:brief');

/**
 * GET /api/lessons/brief?student_email=…[&at=ISO] — the teacher's crib sheet
 * about one student before a lesson (previous lesson, open assignments,
 * practice since, tempo per song part, private notes).
 *
 * Auth: cookie session or `Authorization: Bearer gcrm_…` API key; teacher or
 * admin. A teacher gets only a student they teach (else 404, the same answer
 * as an unknown email, so the endpoint does not reveal other teachers' students).
 */
export async function GET(request: Request) {
  return withApiAuth(request, async ({ roles, profileId }) => {
    if (!roles.isAdmin && !roles.isTeacher) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const params = Object.fromEntries(new URL(request.url).searchParams);
    const parsed = LessonBriefQuerySchema.safeParse(params);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid query', issues: parsed.error.issues },
        { status: 400 }
      );
    }

    try {
      const brief = await getLessonBrief(createAdminClient(), {
        studentEmail: parsed.data.student_email,
        at: parsed.data.at ?? new Date().toISOString(),
        teacherProfileId: profileId,
        isAdmin: roles.isAdmin,
      });
      if ('error' in brief) {
        return NextResponse.json({ error: 'Student not found' }, { status: 404 });
      }
      log.info('[lessons/brief] served', { studentId: brief.student.id });
      return NextResponse.json({ brief });
    } catch (err: unknown) {
      log.error('[lessons/brief] failed', {
        error: err instanceof Error ? err.message : String(err),
      });
      return NextResponse.json({ error: 'Internal error' }, { status: 500 });
    }
  });
}
