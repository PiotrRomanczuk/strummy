import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { withApiAuth } from '@/lib/auth/withApiAuth';
import type { AuthedProfile } from '@/lib/auth/loadAuthedProfile';
import { logger } from '@/lib/logger';
import { getTeacherStudentIds } from '@/lib/services/teacher-students';

// No UI calls this route; it stays until #2047 decides (do not delete).
export async function GET(request: Request) {
  return withApiAuth(request, { requiredRole: 'teacher' }, listOwnStudents);
}

async function listOwnStudents({ profileId }: AuthedProfile) {
  try {
    const supabase = await createClient();

    // Own students = active teacher_student_links (CONTEXT.md: not through
    // `lessons`) — includes students added before their first lesson and
    // drops those whose collaboration was ended.
    const studentIds = await getTeacherStudentIds(supabase, profileId);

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
