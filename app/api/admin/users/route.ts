import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { withApiAuth } from '@/lib/auth/withApiAuth';
import { logger } from '@/lib/logger';

// No UI calls this route; it stays until #2047 decides (do not delete).
export async function GET(request: Request) {
  return withApiAuth(request, { requiredRole: 'admin' }, listAllUsers);
}

async function listAllUsers() {
  try {
    const supabase = await createClient();

    // Get all users with their role flags directly from profiles
    const { data: users, error: usersError } = await supabase
      .from('profiles')
      .select('id, full_name, is_admin, is_teacher, is_student')
      .order('full_name');

    if (usersError) {
      return NextResponse.json({ error: usersError.message }, { status: 500 });
    }

    return NextResponse.json({ users: users || [] });
  } catch (error) {
    logger.error('Error fetching users:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
