import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { logger } from '@/lib/logger';
import { getTeacherStudentIds } from '@/lib/services/teacher-students';

export async function GET() {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Check teacher role from profiles table boolean flags
    const { data: profile } = await supabase
      .from('profiles')
      .select('id, is_teacher')
      .eq('user_id', user.id)
      .single();

    if (!profile?.is_teacher) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    // Own students = active teacher_student_links (CONTEXT.md: not through
    // `lessons`) — includes students added before their first lesson and
    // drops those whose collaboration was ended.
    const studentIds = await getTeacherStudentIds(supabase, profile.id);

    if (studentIds.length === 0) {
      return NextResponse.json({ students: [] });
    }

    // Fetch only the profiles of this teacher's own students
    const { data: students, error: studentsError } = await supabase
      .from('profiles')
      .select('id, full_name')
      .in('id', studentIds)
      .order('full_name');

    if (studentsError) {
      return NextResponse.json({ error: studentsError.message }, { status: 500 });
    }

    const flatStudents = (students || []).map((s) => ({
      id: s.id,
      full_name: s.full_name,
      is_student: true,
    }));

    return NextResponse.json({ students: flatStudents });
  } catch (error) {
    logger.error('Error fetching teacher students:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
