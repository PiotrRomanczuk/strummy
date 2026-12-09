import { createClient } from '@/lib/supabase/server';
import { NextResponse } from 'next/server';
import { withApiAuth } from '@/lib/auth/withApiAuth';
import { logger } from '@/lib/logger';

// Lists every profile in the system, so admin only: a teacher reads their own
// students through /api/users or /api/teacher/students. No UI calls this
// route; it stays until #2047 decides (do not delete).
export async function GET(request: Request) {
  return withApiAuth(request, { requiredRole: 'admin' }, listAllProfiles);
}

async function listAllProfiles() {
  try {
    const supabase = await createClient();

    // Fetch all profiles with explicit column selection
    const { data: profiles, error } = await supabase
      .from('profiles')
      .select(
        'id, email, full_name, is_admin, is_teacher, is_student, is_shadow, is_active, student_status, created_at, updated_at'
      )
      .order('full_name', { ascending: true });

    if (error) {
      logger.error('Error fetching profiles:', error);
      return NextResponse.json({ error: 'Failed to fetch profiles' }, { status: 500 });
    }

    return NextResponse.json(profiles || []);
  } catch (error) {
    logger.error('Error in profiles API:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
