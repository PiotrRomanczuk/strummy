import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { parseId } from '@/lib/api/validate-id';
import { mapSupabaseError } from '@/lib/api/errors';
import { withApiAuth } from '@/lib/auth/withApiAuth';
import { apiReadClient } from '@/lib/auth/api-read-client';
import { participantFilter } from '@/lib/supabase/filter-pattern';

const NO_ROW = '00000000-0000-0000-0000-000000000000';
import { updateLessonHandler, deleteLessonHandler } from '../handlers';
import { TEST_ACCOUNT_MUTATION_ERROR, isDemoMutationBlocked } from '@/lib/auth/test-account-guard';
import { logger } from '@/lib/logger';

/**
 * GET /api/lessons/[id]
 * Get a single lesson.
 *
 * Visibility (admin / teacher of this lesson / student in this lesson) is
 * enforced by RLS — see ADR-0001. If RLS hides the row, `maybeSingle()`
 * returns null and we respond 404, indistinguishable from a real not-found.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return withApiAuth(request, { allowApiKey: true }, async (authed) => {
    try {
      const { id } = await params;

      const parsed = parseId(id, 'Lesson');
      if (!parsed.ok) return parsed.response;
      // API key: service client limited to the caller's own lessons (#3735).
      const { supabase, ownerScope } = await apiReadClient(authed, request);

      let query = supabase
        .from('lessons')
        .select(
          'id, teacher_id, student_id, status, lesson_teacher_number, scheduled_at, notes, created_at, updated_at'
        )
        .eq('id', parsed.id);
      const own = ownerScope ? participantFilter(ownerScope) : null;
      if (ownerScope) query = own ? query.or(own) : query.eq('id', NO_ROW);
      const { data: lesson, error } = await query.maybeSingle();

      if (error) {
        logger.error('Error fetching lesson:', error);
        return NextResponse.json({ error: mapSupabaseError(error) }, { status: 500 });
      }

      if (!lesson) {
        return NextResponse.json({ error: 'Lesson not found' }, { status: 404 });
      }

      return NextResponse.json(lesson);
    } catch (error) {
      logger.error('Error in lesson API:', error);
      return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
  });
}

/**
 * PUT /api/lessons/[id]
 * Update a lesson (admin/teacher only). `warnings` in the answer lists what did
 * not follow the saved lesson (Google Calendar), as POST /api/lessons does.
 */
export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return withApiAuth(request, { allowApiKey: true }, async ({ user, profileId, roles, flags }) => {
    try {
      if (isDemoMutationBlocked(flags.isDevelopment)) {
        return NextResponse.json({ error: TEST_ACCOUNT_MUTATION_ERROR }, { status: 403 });
      }

      const { id } = await params;

      const parsed = parseId(id, 'Lesson');
      if (!parsed.ok) return parsed.response;
      const supabase = await createClient();
      const body = await request.json();
      const result = await updateLessonHandler(
        supabase,
        user,
        { ...roles, profileId },
        parsed.id,
        body
      );

      if (result.error) {
        const { error, warnings, status } = result;
        return NextResponse.json({ error, ...(warnings && { warnings }) }, { status });
      }

      return NextResponse.json(result.lesson, { status: result.status });
    } catch (error) {
      logger.error('Error in lesson update API:', error);
      return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
  });
}

/**
 * DELETE /api/lessons/[id]
 * Delete a lesson (admin/teacher only)
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return withApiAuth(request, { allowApiKey: true }, async ({ user, profileId, roles, flags }) => {
    try {
      if (isDemoMutationBlocked(flags.isDevelopment)) {
        return NextResponse.json({ error: TEST_ACCOUNT_MUTATION_ERROR }, { status: 403 });
      }

      const { id } = await params;

      const parsed = parseId(id, 'Lesson');
      if (!parsed.ok) return parsed.response;
      const supabase = await createClient();
      const result = await deleteLessonHandler(supabase, user, { ...roles, profileId }, parsed.id);

      if (result.error) {
        return NextResponse.json({ error: result.error }, { status: result.status });
      }

      return NextResponse.json({ success: true }, { status: result.status });
    } catch (error) {
      logger.error('Error in lesson delete API:', error);
      return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
  });
}
