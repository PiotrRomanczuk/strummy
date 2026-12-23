import { createTypedClient } from '@/lib/supabase/typed-server';
import { containsPattern } from '@/lib/supabase/filter-pattern';
import { createAdminClient } from '@/lib/supabase/admin';
import { withApiAuth } from '@/lib/auth/withApiAuth';
import type { AuthedProfile } from '@/lib/auth/loadAuthedProfile';
import { randomUUID } from 'crypto';
import { maskShadowEmail } from '@/lib/auth/shadow-email';
import { inviteMetadataFor } from '@/lib/auth/invite-metadata';
import { z } from 'zod';
import {
  logShadowUserCreated,
  logAdminUserCreated,
  logShadowInviteEmailSet,
  logShadowInviteSent,
} from '@/lib/auth/auth-event-logger';
import { logger } from '@/lib/logger';
import { StudentIntakeFieldsSchema, toProfileColumns } from '@/schemas/StudentIntakeSchema';
import { sendUserInvite } from '@/app/dashboard/actions';
import { getTeacherStudentIds, linkStudentToTeacher } from '@/lib/services/teacher-students';
import { Constants, type Database } from '@/types/database.types';
import { refuseClaimedProfile, refuseTakenAddress } from './create-user-guards';

type ProfilesUpdate = Database['public']['Tables']['profiles']['Update'];

// `?studentStatus=`: one of the student_status enum values; 'all' or nothing
// means no filter. Anything else used to reach Postgres and fail as a 500.
const StudentStatusFilterSchema = z.enum(Constants.public.Enums.student_status);

const CreateUserSchema = z
  .object({
    email: z.string().email().optional().or(z.literal('')),
    firstName: z.string().max(255).optional(),
    lastName: z.string().max(255).optional(),
    full_name: z.string().max(255).optional(),
    phone: z.string().max(50).optional(),
    notes: z.string().max(5000).optional(),
    goals: z.string().max(5000).optional(),
    isAdmin: z.boolean().optional(),
    isTeacher: z.boolean().optional(),
    isStudent: z.boolean().optional(),
    isShadow: z.boolean().optional(),
    // Normalised like GoTrue stores auth emails, so the signup claim matches it.
    inviteEmail: z.string().trim().toLowerCase().email().optional().or(z.literal('')),
  })
  .merge(StudentIntakeFieldsSchema);

const PatchUserSchema = z.object({
  userId: z.string().uuid(),
  inviteEmail: z.string().trim().toLowerCase().email('Invalid invite email'),
});

// Every signed-in role may list: the handler narrows a teacher to their own
// students and a student to their own profile.
export async function GET(request: Request) {
  return withApiAuth(request, { requiredRole: ['admin', 'teacher', 'student'] }, listUsers);
}

async function listUsers({ user, profileId, roles }: AuthedProfile, request: Request) {
  try {
    const { isAdmin, isTeacher, isStudent } = roles;
    const supabase = await createTypedClient();
    const url = new URL(request.url);

    // Filtering parameters
    const searchQuery = url.searchParams.get('search');
    const roleFilter = url.searchParams.get('role');
    const studentStatusParam = url.searchParams.get('studentStatus') || 'all';
    const studentStatus = StudentStatusFilterSchema.safeParse(studentStatusParam);
    if (studentStatusParam !== 'all' && !studentStatus.success) {
      return Response.json({ error: 'Invalid studentStatus' }, { status: 400 });
    }
    const activeFilter = url.searchParams.get('active');
    const limit = parseInt(url.searchParams.get('limit') || '50');
    const offset = parseInt(url.searchParams.get('offset') || '0');

    // Student role: can only see their own profile
    if (isStudent && !isAdmin && !isTeacher) {
      const { data, error } = await supabase
        .from('profiles')
        .select(
          'id, email, full_name, avatar_url, is_admin, is_teacher, is_student, is_shadow, is_active, student_status, created_at, updated_at'
        )
        .eq('user_id', user.id)
        .single();

      if (error || !data) {
        return Response.json({ error: 'Profile not found' }, { status: 404 });
      }

      const mapped = {
        id: data.id,
        email: maskShadowEmail(data.email),
        firstName: null,
        lastName: null,
        full_name: data.full_name,
        avatar_url: data.avatar_url ?? null,
        isAdmin: data.is_admin,
        isTeacher: data.is_teacher,
        isStudent: data.is_student,
        isShadow: data.is_shadow,
        isActive: data.is_active ?? true,
        isRegistered: !data.is_shadow,
        studentStatus: data.student_status ?? 'active',
        created_at: data.created_at,
        updated_at: data.updated_at,
      };

      return Response.json({ data: [mapped], total: 1, limit, offset }, { status: 200 });
    }

    // Teacher role: only their own students — active teacher_student_links
    // (the teacher_students view), which exist before the first lesson.
    let allowedStudentIds: string[] | null = null;
    if (isTeacher && !isAdmin) {
      // Keyed by profiles.id, never the auth id (`user.id`): the two are
      // independent id spaces since the July 2026 rebuild.
      allowedStudentIds = await getTeacherStudentIds(supabase, profileId);

      // If teacher has no students, return empty result
      if (allowedStudentIds.length === 0) {
        return Response.json({ data: [], total: 0, limit, offset }, { status: 200 });
      }
    }

    // Build query
    let query = supabase
      .from('profiles')
      .select(
        'id, email, full_name, avatar_url, is_admin, is_teacher, is_student, is_shadow, is_active, student_status, created_at, updated_at',
        { count: 'exact' }
      );

    // For teachers, restrict to their students only
    if (allowedStudentIds !== null) {
      query = query.in('id', allowedStudentIds);
    }

    if (searchQuery) {
      const pattern = containsPattern(searchQuery);
      query = query.or(`email.ilike.${pattern},full_name.ilike.${pattern}`);
    }

    if (roleFilter) {
      if (roleFilter === 'admin') {
        query = query.eq('is_admin', true);
      } else if (roleFilter === 'teacher') {
        query = query.eq('is_teacher', true);
      } else if (roleFilter === 'student') {
        query = query.eq('is_student', true);
      } else if (roleFilter === 'shadow') {
        query = query.eq('is_shadow', true);
      }
    }

    // Filter by student status (only applies to students)
    if (studentStatus.success) {
      query = query.eq('student_status', studentStatus.data);
    }

    // Filter by account active status
    if (activeFilter !== null) {
      query = query.eq('is_active', activeFilter === 'true');
    }

    const { data, error, count } = await query
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) {
      return Response.json({ error: 'Internal server error' }, { status: 500 });
    }

    const mappedData = (data || []).map((profile) => ({
      id: profile.id,
      email: maskShadowEmail(profile.email),
      firstName: null,
      lastName: null,
      full_name: profile.full_name,
      avatar_url: profile.avatar_url ?? null,
      isAdmin: profile.is_admin,
      isTeacher: profile.is_teacher,
      isStudent: profile.is_student,
      isShadow: profile.is_shadow,
      isActive: profile.is_active ?? true,
      isRegistered: !profile.is_shadow,
      studentStatus: profile.student_status ?? 'active',
      created_at: profile.created_at,
      updated_at: profile.updated_at,
    }));

    return Response.json(
      {
        data: mappedData,
        total: count || 0,
        limit,
        offset,
      },
      { status: 200 }
    );
  } catch (error) {
    logger.error('Error fetching users:', error);
    return Response.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  return withApiAuth(request, { requiredRole: ['admin', 'teacher'], blockDemo: true }, createUser);
}

/** The shadow profile just inserted, or its known fields when the read fails: an
 * error for a student who does exist would invite a retry and a duplicate. */
async function readNewShadow(
  supabase: Awaited<ReturnType<typeof createTypedClient>>,
  id: string,
  email: string
) {
  const { data, error } = await supabase.from('profiles').select().eq('id', id).single();
  if (error) logger.error('Could not read back the new shadow profile:', error);
  return data ?? { id, email, is_shadow: true };
}

async function createUser(
  { user, profileId: callerProfileId, roles }: AuthedProfile,
  request: Request
) {
  try {
    const { isAdmin, isTeacher } = roles;
    let rawBody;
    try {
      const text = await request.text();
      if (!text) {
        return Response.json({ error: 'Empty request body' }, { status: 400 });
      }
      rawBody = JSON.parse(text);
    } catch (e) {
      logger.error('Error parsing JSON body:', e);
      return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
    }

    const parsed = CreateUserSchema.safeParse(rawBody);
    if (!parsed.success) {
      return Response.json({ error: parsed.error.issues[0].message }, { status: 400 });
    }

    const {
      email,
      firstName,
      lastName,
      full_name, // Accept full_name directly too
      phone,
      notes,
      isAdmin: reqIsAdmin,
      isTeacher: reqIsTeacher,
      isStudent: reqIsStudent,
      inviteEmail,
    } = parsed.data;

    // Scope check — stays here, the gate only knows the caller's role: a
    // teacher may create students, never staff.
    if (!isAdmin && isTeacher) {
      // Teachers can ONLY create Students
      if (reqIsAdmin || reqIsTeacher) {
        return Response.json({ error: 'Teachers can only create students' }, { status: 403 });
      }
      // An account comes from the student accepting the invite, not from the teacher
      if (email) {
        return Response.json(
          { error: 'Teachers add a student without an account and invite them' },
          { status: 403 }
        );
      }
    }

    const supabase = await createTypedClient();
    // The admin client is needed for an account with an e-mail: only the
    // service role creates auth users, and the profile the trigger mints for
    // it is not visible to the caller until it is linked. Its writes touch
    // only the account and profile this request creates.
    const supabaseAdmin = createAdminClient();

    // Construct full_name
    let finalFullName = full_name;
    if (!finalFullName && (firstName || lastName)) {
      finalFullName = `${firstName || ''} ${lastName || ''}`.trim();
    }

    // Clean up $$$ from name if present (common in imported data)
    if (finalFullName && finalFullName.includes('$$$')) {
      finalFullName = finalFullName.replace(/\$\$\$\s*/g, '').trim();
    }

    let finalEmail = email;

    if (!email || email.trim() === '') {
      // Shadow User Creation - profile only, no auth user. Inserted with the
      // caller's client, so the DB links it to the creating teacher
      // (trg_profiles_link_creating_teacher, migration 20261203130000).
      const newId = randomUUID();
      finalEmail = `shadow_${newId}@placeholder.com`;

      const inviteEmailValue = inviteEmail?.trim() || null;
      const studentColumns = toProfileColumns(parsed.data);

      // No .select() on the insert: a teacher reads a student through that link,
      // and it does not exist yet while the insert statement returns its row.
      const { error: profileError } = await supabase.from('profiles').insert([
        {
          id: newId,
          email: finalEmail,
          full_name: finalFullName || null,
          phone: phone || null,
          notes: notes || null,
          is_admin: reqIsAdmin || false,
          is_teacher: reqIsTeacher || false,
          is_student: reqIsStudent || true,
          is_shadow: true,
          invite_email: inviteEmailValue,
          ...studentColumns,
        },
      ]);

      if (profileError) {
        logger.error('Shadow profile insert error:', {
          code: profileError.code,
          message: profileError.message,
          details: profileError.details,
        });
        return Response.json(
          { error: profileError.message || 'Internal server error' },
          { status: 500 }
        );
      }

      const profileData = await readNewShadow(supabase, newId, finalEmail);

      logShadowUserCreated(finalEmail, user.id, newId);

      // A student added with an e-mail is invited right away — the separate
      // Invite button stays for re-sends. Best-effort: the profile exists
      // either way and the response says whether the mail went out.
      let inviteSent = false;
      if (inviteEmailValue) {
        try {
          await sendUserInvite(newId);
          inviteSent = true;
        } catch (inviteError) {
          logger.warn('Shadow profile created but the invite could not be sent', {
            profileId: newId,
            error: inviteError instanceof Error ? inviteError.message : String(inviteError),
          });
        }
      }
      return Response.json({ ...profileData, inviteSent }, { status: 201 });
    }

    // Real User Creation - create in auth.users (trigger creates profile)
    const takenAddress = await refuseTakenAddress(supabaseAdmin, email);
    if (takenAddress) return takenAddress;

    // Create user in auth.users - this triggers handle_new_user to create profile
    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email: email,
      email_confirm: true, // Auto-confirm email
      user_metadata: {
        firstName: firstName || '',
        lastName: lastName || '',
        full_name: finalFullName || '',
      },
    });

    if (authError) {
      logger.error('Error creating auth user:', authError);
      return Response.json({ error: authError.message }, { status: 500 });
    }

    const userId = authData.user.id;
    logAdminUserCreated(email, user.id, userId);

    // The handle_new_user trigger mints an independent profiles.id and links
    // it via user_id — post-S2 that id is NOT the same as the auth id above,
    // so look up the row the trigger actually created rather than assuming
    // `profiles.id === userId` (that update would silently match 0 rows).
    const { data: newProfile, error: profileLookupError } = await supabaseAdmin
      .from('profiles')
      .select('id, created_at, updated_at')
      .eq('user_id', userId)
      .single();

    if (profileLookupError || !newProfile) {
      logger.error('Error finding profile created by handle_new_user trigger:', {
        error: profileLookupError,
        userId,
      });
      return Response.json(
        { error: 'User created but profile could not be found' },
        { status: 500 }
      );
    }

    const claimedProfile = refuseClaimedProfile(newProfile, userId);
    if (claimedProfile) return claimedProfile;

    const profileId = newProfile.id;

    // The service role created this profile, so no trigger knows the teacher:
    // link it here, or the teacher cannot see the student they just added.
    // A failed link is returned as `linkError` so the caller can tell the
    // teacher, instead of a silent 201 for a student they then cannot see.
    let linkError: string | undefined;
    if (isTeacher && reqIsStudent !== false) {
      const link = await linkStudentToTeacher(supabaseAdmin, callerProfileId, profileId);
      if (link.error) {
        logger.error('Could not link new student to teacher', { error: link.error });
        linkError = 'Student created but not linked to you — ask an admin to link them.';
      }
    }

    // Update the profile with additional fields (trigger creates basic profile)
    const realUserUpdate: Record<string, unknown> = {
      full_name: finalFullName || null,
      phone: phone || null,
      notes: notes || null,
      is_admin: reqIsAdmin || false,
      is_teacher: reqIsTeacher || false,
      is_student: reqIsStudent !== false, // Default to true unless explicitly false
      is_shadow: false,
      ...toProfileColumns(parsed.data),
    };

    const { data: profileData, error: updateError } = await supabaseAdmin
      .from('profiles')
      .update(realUserUpdate as ProfilesUpdate)
      .eq('id', profileId)
      .select()
      .single();

    if (updateError) {
      logger.error('Error updating profile:', updateError);
      // Profile was created by trigger, just couldn't update extra fields
      // Return success anyway with basic data
      return Response.json({ id: profileId, email: email, linkError }, { status: 201 });
    }

    return Response.json({ ...profileData, linkError }, { status: 201 });
  } catch (error) {
    logger.error('Error creating user:', error);
    return Response.json({ error: 'Internal server error' }, { status: 500 });
  }
}

/**
 * PATCH /api/users — Set invite_email on a shadow profile.
 * When the student later signs up with this email, the handle_new_user
 * trigger will auto-link them to this shadow profile.
 */
export async function PATCH(request: Request) {
  return withApiAuth(
    request,
    { requiredRole: ['admin', 'teacher'], blockDemo: true },
    setShadowInviteEmail
  );
}

async function setShadowInviteEmail({ user }: AuthedProfile, request: Request) {
  try {
    const rawBody = await request.json();
    const parsed = PatchUserSchema.safeParse(rawBody);
    if (!parsed.success) {
      return Response.json({ error: parsed.error.issues[0].message }, { status: 400 });
    }

    const { userId, inviteEmail } = parsed.data;
    const supabase = await createTypedClient();

    // Verify the profile exists and is a shadow user
    const { data: profile, error: fetchError } = await supabase
      .from('profiles')
      .select('id, is_shadow')
      .eq('id', userId)
      .single();

    if (fetchError || !profile) {
      return Response.json({ error: 'Profile not found' }, { status: 404 });
    }

    if (!profile.is_shadow) {
      return Response.json(
        { error: 'invite_email can only be set on shadow profiles' },
        { status: 400 }
      );
    }

    // Scope: the read above ran on the caller's client, so RLS already limited
    // `userId` to a profile the caller may see. The admin client is needed for
    // the address check (a teacher does not see other teachers' students) and
    // to send the auth invite below.
    const supabaseAdmin = createAdminClient();
    const takenAddress = await refuseTakenAddress(supabaseAdmin, inviteEmail, userId);
    if (takenAddress) return takenAddress;

    const { data: updated, error: updateError } = await supabase
      .from('profiles')
      .update({ invite_email: inviteEmail })
      .eq('id', userId)
      .select()
      .single();

    if (updateError) {
      logger.error('Error setting invite_email:', updateError);
      return Response.json({ error: 'Internal server error' }, { status: 500 });
    }

    // TODO(phase-0.1): remove try/catch once bucket-A tables are restored to prod
    try {
      await logShadowInviteEmailSet(inviteEmail, user.id, userId);
    } catch (logError) {
      logger.error('Failed to log shadow_invite_email_set', logError);
    }

    // Set-and-send: dispatch the Supabase invite so the student can claim this
    // shadow profile. The handle_new_user trigger matches invite_email on signup
    // and transfers all references (ADR-0002). A shadow WITH invite_email is
    // exactly who we invite — no is_shadow rejection here (spec 06 §6.1).
    const baseUrl =
      process.env.NEXT_PUBLIC_APP_URL ||
      process.env.NEXT_PUBLIC_SITE_URL ||
      'http://localhost:3000';

    // The update above also ran on the caller's client: a profile the caller
    // may not edit has returned a 500 before this line.
    const { error: inviteError } = await supabaseAdmin.auth.admin.inviteUserByEmail(inviteEmail, {
      redirectTo: `${baseUrl}/accept-invitation`,
      data: await inviteMetadataFor(supabaseAdmin, user.id),
    });

    if (inviteError) {
      logger.error('Failed to send shadow invite:', inviteError);
      return Response.json(
        { error: `Invite email saved but sending failed: ${inviteError.message}` },
        { status: 502 }
      );
    }

    // TODO(phase-0.1): remove try/catch once bucket-A tables are restored to prod
    try {
      await logShadowInviteSent(inviteEmail, user.id, userId);
    } catch (logError) {
      logger.error('Failed to log shadow_invite_sent', logError);
    }

    return Response.json(updated, { status: 200 });
  } catch (error) {
    logger.error('Error in PATCH /api/users:', error);
    return Response.json({ error: 'Internal server error' }, { status: 500 });
  }
}
