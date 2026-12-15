import { createTypedClient } from '@/lib/supabase/typed-server';
import { withApiAuth } from '@/lib/auth/withApiAuth';
import { apiErrorResponse } from '@/lib/api/error-response';
import { z } from 'zod';
import { PhoneSchema } from '@/schemas/shared/phone';
import type { TablesUpdate } from '@/types/database.types';

const ProfileUpdateSchema = z.object({
  first_name: z.string().max(100).optional(),
  last_name: z.string().max(100).optional(),
  full_name: z.string().max(255).optional(),
  phone: PhoneSchema,
  avatar_url: z.string().url().optional().nullable(),
});

const PROFILE_COLUMNS =
  'id, email, first_name, last_name, full_name, phone, avatar_url, is_admin, is_teacher, is_student, is_active, deletion_requested_at, created_at, updated_at';

export async function GET(request: Request) {
  return withApiAuth(request, async ({ user }) => {
    const supabase = await createTypedClient();

    // `profiles.id` is an independent PK from `auth.uid()` since the July 27
    // rebuild — `user.id` here is the auth session id, so match on `user_id`.
    const { data, error } = await supabase
      .from('profiles')
      .select(PROFILE_COLUMNS)
      .eq('user_id', user.id)
      .single();

    if (error || !data) return apiErrorResponse('Profile not found', 404);

    return Response.json(data, { status: 200 });
  });
}

export async function PUT(request: Request) {
  return withApiAuth(request, async ({ user }) => {
    let body;
    try {
      body = await request.json();
    } catch {
      return apiErrorResponse('Invalid JSON body', 400);
    }

    const parsed = ProfileUpdateSchema.safeParse(body);

    if (!parsed.success) {
      return apiErrorResponse(
        'Validation failed',
        400,
        parsed.error.flatten().fieldErrors as Record<string, string[]>
      );
    }

    const updates: TablesUpdate<'profiles'> = {};
    if (parsed.data.first_name !== undefined) updates.first_name = parsed.data.first_name;
    if (parsed.data.last_name !== undefined) updates.last_name = parsed.data.last_name;
    if (parsed.data.full_name !== undefined) updates.full_name = parsed.data.full_name;
    if (parsed.data.phone !== undefined) updates.phone = parsed.data.phone;
    if (parsed.data.avatar_url !== undefined) updates.avatar_url = parsed.data.avatar_url;

    if (Object.keys(updates).length === 0) return apiErrorResponse('No fields to update', 400);

    const supabase = await createTypedClient();

    // `profiles.id` is an independent PK from `auth.uid()` since the July 27
    // rebuild — `user.id` here is the auth session id, so match on `user_id`.
    const { data, error } = await supabase
      .from('profiles')
      .update(updates)
      .eq('user_id', user.id)
      .select(PROFILE_COLUMNS)
      .single();

    if (error) return apiErrorResponse('Failed to update profile', 500);

    return Response.json(data, { status: 200 });
  });
}
