import { containsFilter } from '@/lib/supabase/filter-pattern';
import { NextRequest, NextResponse } from 'next/server';
import { LessonStatusEnum, type LessonWithProfiles } from '@/schemas';
import { apiReadClient } from '@/lib/auth/api-read-client';
import { withApiAuth } from '@/lib/auth/withApiAuth';
import { logger } from '@/lib/logger';

export async function GET(request: NextRequest) {
  return withApiAuth(request, async (authed) => {
    const { user, profileId, roles } = authed;
    try {
      const { supabase } = await apiReadClient(authed, request);
      const { searchParams } = new URL(request.url);

      const query = searchParams.get('q') || '';
      const status = searchParams.get('status');
      const studentId = searchParams.get('studentId');
      const teacherId = searchParams.get('teacherId');
      const dateFrom = searchParams.get('dateFrom');
      const dateTo = searchParams.get('dateTo');
      const sortBy = searchParams.get('sortBy') || 'created_at';
      const sortOrder = searchParams.get('sortOrder') || 'desc';
      const limit = parseInt(searchParams.get('limit') || '20');
      const offset = parseInt(searchParams.get('offset') || '0');

      let supabaseQuery = supabase.from('lessons').select(`
        *,
        profile:profiles!lessons_student_id_fkey(email, full_name),
        teacher_profile:teacher_cards!lessons_teacher_id_fkey(email, full_name)
      `);

      // Apply role-based access control
      if (roles.isAdmin) {
        // Admins see all lessons
      } else if (roles.isTeacher) {
        supabaseQuery = supabaseQuery.eq('teacher_id', profileId);
      } else {
        supabaseQuery = supabaseQuery.eq('student_id', profileId);
      }

      // Exclude soft-deleted lessons
      supabaseQuery = supabaseQuery.is('deleted_at', null);

      // Apply filters
      const search = containsFilter(['title', 'notes'], query);
      if (search) supabaseQuery = supabaseQuery.or(search);

      if (status) {
        try {
          LessonStatusEnum.parse(status.toUpperCase());
          supabaseQuery = supabaseQuery.eq('status', status.toUpperCase());
        } catch {
          return NextResponse.json({ error: 'Invalid status filter' }, { status: 400 });
        }
      }

      if (studentId) {
        supabaseQuery = supabaseQuery.eq('student_id', studentId);
      }

      if (teacherId) {
        supabaseQuery = supabaseQuery.eq('teacher_id', teacherId);
      }

      if (dateFrom) {
        supabaseQuery = supabaseQuery.gte('scheduled_at', dateFrom);
      }

      if (dateTo) {
        supabaseQuery = supabaseQuery.lte('scheduled_at', dateTo);
      }

      // Apply sorting
      const validSortFields = [
        'title',
        'scheduled_at',
        'created_at',
        'updated_at',
        'lesson_number',
      ];
      const validSortOrders = ['asc', 'desc'];

      if (validSortFields.includes(sortBy) && validSortOrders.includes(sortOrder)) {
        supabaseQuery = supabaseQuery.order(sortBy, { ascending: sortOrder === 'asc' });
      } else {
        supabaseQuery = supabaseQuery.order('created_at', { ascending: false });
      }

      // Apply pagination
      supabaseQuery = supabaseQuery.range(offset, offset + limit - 1);

      const { data: lessons, error, count } = await supabaseQuery;

      if (error) {
        logger.error('Error searching lessons:', error);
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      // Validate the response data
      const validatedLessons: LessonWithProfiles[] = [];
      for (const lesson of lessons || []) {
        try {
          // Basic validation - we'll use a simplified schema for search results
          if (lesson.id && lesson.student_id && lesson.teacher_id) {
            validatedLessons.push(lesson as LessonWithProfiles);
          }
        } catch (validationError) {
          logger.error('Lesson validation error:', validationError);
          // Continue with other lessons even if one fails validation
        }
      }

      return NextResponse.json({
        lessons: validatedLessons,
        total: count || validatedLessons.length,
        limit,
        offset,
        hasMore: validatedLessons.length === limit,
      });
    } catch (error) {
      logger.error('Error in lesson search API:', error);
      return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
  });
}
