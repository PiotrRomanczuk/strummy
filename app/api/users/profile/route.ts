import { createTypedClient } from '@/lib/supabase/typed-server';
import { withApiAuth } from '@/lib/auth/withApiAuth';
import { apiErrorResponse } from '@/lib/api/error-response';
import { z } from 'zod';
import { PhoneSchema } from '@/schemas/shared/phone';
import { avatarUrlSchema } from '@/schemas/shared/avatar-url';
import {
  FirstNameSchema,
  FullNameSchema,
  FULL_NAME_MAX,
  LastNameSchema,
  deriveFullName,
} from '@/schemas/shared/profile-name';
import { allowedAvatarOrigins } from '@/lib/storage/avatar-origins';
import { isAvatarUploadEnabled } from '@/lib/storage/avatar-upload-flag';
import { LOCALES } from '@/i18n/locales';
import type { TablesUpdate } from '@/types/database.types';

/**
 * What a person may change about themselves. Strict: any other key (roles,
 * email, parent, status, notes...) refuses the request instead of being
 * dropped quietly, so a client that sends one finds out.
 */
const ProfileUpdateSchema = () =>
  z
    .object({
      first_name: FirstNameSchema.optional(),
      last_name: LastNameSchema.optional(),
      full_name: FullNameSchema.optional(),
      phone: PhoneSchema,
      avatar_url: avatarUrlSchema(allowedAvatarOrigins(), isAvatarUploadEnabled()).optional(),
      locale: z.enum(LOCALES).optional(),
    })
    .strict();

const PROFILE_COLUMNS =
  'id, email, first_name, last_name, full_name, phone, avatar_url, is_admin, is_teacher, is_student, is_active, locale, deletion_requested_at, created_at, updated_at';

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
  return withApiAuth(
    request,
    async ({ user }) => {
      let body;
      try {
        body = await request.json();
      } catch {
        return apiErrorResponse('Invalid JSON body', 400);
      }

      const parsed = ProfileUpdateSchema().safeParse(body);
      if (!parsed.success) {
        return apiErrorResponse(
          'Validation failed',
          400,
          parsed.error.flatten().fieldErrors as Record<string, string[]>
        );
      }

      const supabase = await createTypedClient();
      const updates: TablesUpdate<'profiles'> = { ...parsed.data };
      if (updates.full_name === undefined) {
        const derived = await derivedFullName(supabase, user.id, parsed.data);
        if (derived.error) return apiErrorResponse(derived.error, derived.status);
        if (derived.fullName !== undefined) updates.full_name = derived.fullName;
      }
      if (Object.keys(updates).length === 0) return apiErrorResponse('No fields to update', 400);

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
    },
    { blockDemo: true }
  );
}

type NameParts = { first_name?: string; last_name?: string };
type DerivedName =
  | { fullName: string | null | undefined; error?: undefined }
  | { error: string; status: number; fullName?: undefined };

/**
 * `full_name` follows the first/last name the same way the sign-up trigger
 * derives it. Only one half sent: the other is read from the stored row.
 */
async function derivedFullName(
  supabase: Awaited<ReturnType<typeof createTypedClient>>,
  authUserId: string,
  parts: NameParts
): Promise<DerivedName> {
  if (parts.first_name === undefined && parts.last_name === undefined) {
    return { fullName: undefined };
  }
  let { first_name: first, last_name: last } = parts;
  if (first === undefined || last === undefined) {
    const { data, error } = await supabase
      .from('profiles')
      .select('first_name, last_name')
      .eq('user_id', authUserId)
      .single();
    if (error || !data) return { error: 'Failed to update profile', status: 500 };
    first = first ?? data.first_name ?? '';
    last = last ?? data.last_name ?? '';
  }
  const fullName = deriveFullName(first, last);
  if (fullName !== null && fullName.length > FULL_NAME_MAX) {
    return { error: 'Validation failed', status: 400 };
  }
  return { fullName };
}
