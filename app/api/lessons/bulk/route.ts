import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { LessonInputSchema, LessonSchema, type LessonInput, type Lesson } from '@/schemas';
import { withApiAuth } from '@/lib/auth/withApiAuth';
import { logger } from '@/lib/logger';
import { insertLessonRecord } from '../utils';

/**
 * Safely parses a JSON request body.
 * Returns a discriminated result so callers can respond with 400 on malformed
 * or empty bodies instead of throwing into the generic 500 catch.
 */
async function parseJsonBody(
  request: NextRequest
): Promise<{ ok: true; body: Record<string, unknown> } | { ok: false }> {
  try {
    const body = await request.json();
    // An empty body can resolve to null/undefined (instead of throwing) on some
    // runtimes; a non-object JSON primitive is equally unusable. Reject both.
    if (body === null || typeof body !== 'object') {
      return { ok: false };
    }
    return { ok: true, body: body as Record<string, unknown> };
  } catch {
    return { ok: false };
  }
}

export async function POST(request: NextRequest) {
  return withApiAuth(request, async ({ roles }) => {
    try {
      const supabase = await createClient();
      const parsed = await parseJsonBody(request);
      if (!parsed.ok) {
        return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
      }
      const body = parsed.body;

      if (!roles.isAdmin && !roles.isTeacher) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }

      const { lessons } = body;

      if (!Array.isArray(lessons) || lessons.length === 0) {
        return NextResponse.json(
          { error: 'Lessons array is required and cannot be empty' },
          { status: 400 }
        );
      }

      if (lessons.length > 100) {
        return NextResponse.json(
          { error: 'Cannot process more than 100 lessons at once' },
          { status: 400 }
        );
      }

      const results = {
        created: [] as Lesson[],
        errors: [] as Array<{
          index: number;
          error: string;
          details?: unknown;
          data?: unknown;
        }>,
        total: lessons.length,
        success: 0,
        failed: 0,
      };

      // Validate all lessons first
      const validatedLessons: LessonInput[] = [];
      for (let i = 0; i < lessons.length; i++) {
        try {
          const validatedLesson = LessonInputSchema.parse(lessons[i]);
          validatedLessons.push(validatedLesson);
        } catch (validationError) {
          results.errors.push({
            index: i,
            error: 'Validation failed',
            details: validationError,
          });
          results.failed++;
        }
      }

      if (validatedLessons.length === 0) {
        return NextResponse.json(results, { status: 400 });
      }

      // Process validated lessons
      for (let i = 0; i < validatedLessons.length; i++) {
        try {
          const lessonData = validatedLessons[i];
          // The same insert as a single lesson; the database numbers it.
          const { data: lesson, error } = await insertLessonRecord(supabase, lessonData);

          if (error) {
            logger.error('Bulk lesson insert failed', { code: error.code });
            results.errors.push({
              index: i,
              error: 'Failed to create lesson',
              data: lessonData,
            });
            results.failed++;
          } else {
            try {
              const validatedLesson = LessonSchema.parse(lesson);
              results.created.push(validatedLesson);
              results.success++;
            } catch (validationError) {
              results.errors.push({
                index: i,
                error: 'Response validation failed',
                details: validationError,
              });
              results.failed++;
            }
          }
        } catch (error) {
          results.errors.push({
            index: i,
            error: 'Unexpected error',
            details: error,
          });
          results.failed++;
        }
      }

      return NextResponse.json(results);
    } catch (error) {
      logger.error('Error in bulk lesson creation API:', error);
      return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
  });
}

export async function PUT(request: NextRequest) {
  return withApiAuth(request, async ({ roles }) => {
    try {
      const supabase = await createClient();
      const parsed = await parseJsonBody(request);
      if (!parsed.ok) {
        return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
      }
      const body = parsed.body;

      if (!roles.isAdmin && !roles.isTeacher) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }

      const { updates } = body;

      if (!Array.isArray(updates) || updates.length === 0) {
        return NextResponse.json(
          { error: 'Updates array is required and cannot be empty' },
          { status: 400 }
        );
      }

      if (updates.length > 100) {
        return NextResponse.json(
          { error: 'Cannot process more than 100 updates at once' },
          { status: 400 }
        );
      }

      const results = {
        updated: [] as Lesson[],
        errors: [] as Array<{
          index: number;
          error: string;
          details?: unknown;
          lessonId?: string;
        }>,
        total: updates.length,
        success: 0,
        failed: 0,
      };

      // Process updates
      for (let i = 0; i < updates.length; i++) {
        try {
          const { id, ...updateData } = updates[i];

          if (!id) {
            results.errors.push({
              index: i,
              error: 'Lesson ID is required',
            });
            results.failed++;
            continue;
          }

          // Validate update data
          try {
            LessonInputSchema.partial().parse(updateData);
          } catch (validationError) {
            results.errors.push({
              index: i,
              error: 'Validation failed',
              details: validationError,
            });
            results.failed++;
            continue;
          }

          const { data: lesson, error } = await supabase
            .from('lessons')
            .update({
              ...updateData,
              updated_at: new Date().toISOString(),
            })
            .eq('id', id)
            .select()
            .single();

          if (error) {
            results.errors.push({
              index: i,
              error: error.message,
              lessonId: id,
            });
            results.failed++;
          } else {
            try {
              const validatedLesson = LessonSchema.parse(lesson);
              results.updated.push(validatedLesson);
              results.success++;
            } catch (validationError) {
              results.errors.push({
                index: i,
                error: 'Response validation failed',
                details: validationError,
              });
              results.failed++;
            }
          }
        } catch (error) {
          results.errors.push({
            index: i,
            error: 'Unexpected error',
            details: error,
          });
          results.failed++;
        }
      }

      return NextResponse.json(results);
    } catch (error) {
      logger.error('Error in bulk lesson update API:', error);
      return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
  });
}

export async function DELETE(request: NextRequest) {
  return withApiAuth(request, async ({ roles }) => {
    try {
      const supabase = await createClient();
      const parsed = await parseJsonBody(request);
      if (!parsed.ok) {
        return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
      }
      const body = parsed.body;

      if (!roles.isAdmin && !roles.isTeacher) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }

      const { lessonIds } = body;

      if (!Array.isArray(lessonIds) || lessonIds.length === 0) {
        return NextResponse.json(
          { error: 'Lesson IDs array is required and cannot be empty' },
          { status: 400 }
        );
      }

      if (lessonIds.length > 100) {
        return NextResponse.json(
          { error: 'Cannot delete more than 100 lessons at once' },
          { status: 400 }
        );
      }

      const results = {
        deleted: [] as string[],
        errors: [] as Array<{
          index: number;
          error: string;
          lessonId?: string;
          details?: unknown;
        }>,
        total: lessonIds.length,
        success: 0,
        failed: 0,
      };

      // Process deletions
      for (let i = 0; i < lessonIds.length; i++) {
        try {
          const lessonId = lessonIds[i];

          if (!lessonId) {
            results.errors.push({
              index: i,
              error: 'Lesson ID is required',
            });
            results.failed++;
            continue;
          }

          const { error } = await supabase
            .from('lessons')
            .update({ deleted_at: new Date().toISOString() })
            .eq('id', lessonId);

          if (error) {
            results.errors.push({
              index: i,
              error: error.message,
              lessonId,
            });
            results.failed++;
          } else {
            results.deleted.push(lessonId);
            results.success++;
          }
        } catch (error) {
          results.errors.push({
            index: i,
            error: 'Unexpected error',
            details: error,
          });
          results.failed++;
        }
      }

      return NextResponse.json(results);
    } catch (error) {
      logger.error('Error in bulk lesson deletion API:', error);
      return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
  });
}
