import { createTypedClient } from '@/lib/supabase/typed-server';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { isDemoMutationBlocked, TEST_ACCOUNT_MUTATION_ERROR } from '@/lib/auth/test-account-guard';
import { logger } from '@/lib/logger';
import { parseId } from '@/lib/api/validate-id';
import { toProfileColumns } from '@/schemas/StudentIntakeSchema';
import { UserEditSchema, type UserEditInput } from '@/schemas/UserEditSchema';
import {
  ADMIN_ONLY_KEYS,
  toTeacherChanges,
  updateOwnStudent,
} from '@/lib/services/teacher-student-edit';
import type { TablesUpdate } from '@/types/database.types';
import { isOnlyActiveAdmin, removesAdmin } from '@/lib/auth/last-active-admin';
import { saveWithAccountBan } from '@/lib/auth/account-ban';
import { keepAnActiveAdmin } from '@/lib/auth/last-admin-guard';
import { ownProfileRefusal } from './own-profile-guard';

/**
 * Build a true PATCH update payload from a parsed user-update body.
 * Only fields the client actually sent are included; this prevents
 * silently clobbering columns (notably role flags) on partial updates.
 * Always sets updated_at. See STRUM-253.
 */
function buildUserUpdatePayload(body: UserEditInput): TablesUpdate<'profiles'> {
  const payload: TablesUpdate<'profiles'> = {
    updated_at: new Date().toISOString(),
  };

  if (body.full_name !== undefined) {
    payload.full_name = body.full_name;
  } else if (body.firstName !== undefined || body.lastName !== undefined) {
    payload.full_name = `${body.firstName ?? ''} ${body.lastName ?? ''}`.trim();
  }

  if (body.phone !== undefined) payload.phone = body.phone;
  if (body.isAdmin !== undefined) payload.is_admin = body.isAdmin;
  if (body.isTeacher !== undefined) payload.is_teacher = body.isTeacher;
  if (body.isStudent !== undefined) payload.is_student = body.isStudent;
  if (body.isParent !== undefined) payload.is_parent = body.isParent;
  if (body.isActive !== undefined) {
    payload.is_active = body.isActive;
    // Reactivation clears the soft-delete marker; deactivation stamps it.
    payload.deleted_at = body.isActive ? null : new Date().toISOString();
  }
  if (body.parentId !== undefined) payload.parent_id = body.parentId;
  if (body.studentStatus !== undefined) payload.student_status = body.studentStatus;

  // Student intake fields (Identity / Contact / Schedule / Billing). Only
  // non-empty values are emitted, so a partial save never clobbers columns.
  Object.assign(payload, toProfileColumns(body));

  return payload;
}

async function teacherUpdate(
  supabase: Awaited<ReturnType<typeof createTypedClient>>,
  id: string,
  body: UserEditInput
): Promise<Response> {
  if (ADMIN_ONLY_KEYS.some((key) => body[key] !== undefined)) {
    return Response.json({ error: 'Only an admin can change this field' }, { status: 403 });
  }
  if (Object.keys(toTeacherChanges(body)).length === 0) {
    return Response.json({ error: 'No updatable fields provided' }, { status: 400 });
  }
  const result = await updateOwnStudent(supabase, id, body);
  if (result.error) {
    // The database's own text stays in the log.
    logger.error('Teacher edit of a student failed:', result.error);
    return result.isForbidden
      ? Response.json({ error: 'Forbidden' }, { status: 403 })
      : Response.json({ error: 'Could not save the student' }, { status: 500 });
  }
  return Response.json({ id }, { status: 200 });
}

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { user, isAdmin } = await getUserWithRolesSSR();

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }
    // Admin only: teachers may read every profile under RLS, so opening this
    // to them would expose other teachers' students. Signed in but not admin
    // is 403, not 401 (#3754).
    if (!isAdmin) {
      return Response.json({ error: 'Forbidden' }, { status: 403 });
    }

    const parsedId = parseId((await params).id, 'User');
    if (!parsedId.ok) return parsedId.response;
    const { id } = parsedId;
    const supabase = await createTypedClient();

    // Teacher notes live in the staff-only student_private_notes (#1096); the
    // response keeps its `notes` field.
    const [{ data, error }, { data: privateNote, error: noteError }] = await Promise.all([
      supabase
        .from('profiles')
        .select(
          'id, email, full_name, first_name, last_name, phone, is_admin, is_teacher, is_student, is_shadow, is_active, is_parent, parent_id, student_status, invite_email, skill_level, instrument, start_date, avatar_color, parent_name, parent_email, lesson_day_of_week, lesson_time_local, lesson_duration_minutes, lesson_rate, billing_cycle, created_at, updated_at'
        )
        .eq('id', id)
        .single(),
      supabase.from('student_private_notes').select('notes').eq('profile_id', id).maybeSingle(),
    ]);

    if (error || !data) {
      return Response.json({ error: 'User not found' }, { status: 404 });
    }
    // A failed notes query must not look like "no note": the edit form would
    // then save an empty field over the real one.
    if (noteError) {
      logger.error('Error fetching private notes:', noteError);
      return Response.json({ error: 'Internal server error' }, { status: 500 });
    }

    return Response.json({ ...data, notes: privateNote?.notes ?? null }, { status: 200 });
  } catch (error) {
    logger.error('Error fetching user:', error);
    return Response.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { user, profileId, isAdmin, isTeacher, isDevelopment } = await getUserWithRolesSSR();

    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (!isAdmin && !isTeacher) return Response.json({ error: 'Forbidden' }, { status: 403 });
    if (isDemoMutationBlocked(isDevelopment)) {
      return Response.json({ error: TEST_ACCOUNT_MUTATION_ERROR }, { status: 403 });
    }

    const parsedId = parseId((await params).id, 'User');
    if (!parsedId.ok) return parsedId.response;
    const { id } = parsedId;

    let body: UserEditInput;
    try {
      const text = await request.text();
      if (!text) {
        return Response.json({ error: 'Empty request body' }, { status: 400 });
      }
      const parsed = JSON.parse(text);
      const result = UserEditSchema.safeParse(parsed);
      if (!result.success) {
        return Response.json(
          { error: 'Invalid request body', details: result.error.issues },
          { status: 400 }
        );
      }
      body = result.data;
    } catch (e) {
      logger.error('Error parsing JSON body:', e);
      return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
    }

    const supabase = await createTypedClient();

    // A teacher edits only their own student's card fields, through the RPC
    // that enforces both in the database (#1178).
    if (!isAdmin) return teacherUpdate(supabase, id, body);

    const refusal = id === profileId ? ownProfileRefusal(body) : null;
    if (refusal) return Response.json({ error: refusal }, { status: 400 });

    // Validate parentId if provided
    if (body.parentId !== undefined) {
      if (body.parentId === id) {
        return Response.json({ error: 'A user cannot be their own parent' }, { status: 400 });
      }
      if (body.parentId !== null) {
        const { data: parentProfile } = await supabase
          .from('profiles')
          .select('id, is_parent')
          .eq('id', body.parentId)
          .single();
        if (!parentProfile) {
          return Response.json({ error: 'Parent profile not found' }, { status: 400 });
        }
        if (!parentProfile.is_parent) {
          return Response.json({ error: 'Target user is not marked as a parent' }, { status: 400 });
        }
      }
    }

    const updatePayload = buildUserUpdatePayload(body);

    // Only updated_at present means the client sent nothing actionable.
    if (Object.keys(updatePayload).length === 1) {
      return Response.json({ error: 'No updatable fields provided' }, { status: 400 });
    }

    const { data, error, status } = await keepAnActiveAdmin(
      { removesAdmin: removesAdmin(body), isOnlyAdmin: () => isOnlyActiveAdmin(supabase, id) },
      () => supabase.from('profiles').update(updatePayload).eq('id', id).select().single(),
      (update) => saveWithAccountBan(id, body.isActive, update)
    );
    if (error) return Response.json({ error }, { status });

    return Response.json(data, { status: 200 });
  } catch (error) {
    logger.error('Error updating user:', error);
    return Response.json({ error: 'Internal server error' }, { status: 500 });
  }
}

/**
 * Soft-delete (deactivate) a Profile. Sets is_active=false + deleted_at via the
 * cookie-bound client (RLS admits admin) and bans the sign-in account first
 * (lib/auth/account-ban.ts). NEVER hard-deletes — FKs to lessons/assignments/repertoire are kept
 * (MASTER_SPEC ledger D-09). Reactivate via PUT with isActive=true.
 */
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { user, profileId, isAdmin, isDevelopment } = await getUserWithRolesSSR();

    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (!isAdmin) return Response.json({ error: 'Forbidden' }, { status: 403 });
    if (isDemoMutationBlocked(isDevelopment)) {
      return Response.json({ error: TEST_ACCOUNT_MUTATION_ERROR }, { status: 403 });
    }

    const parsedId = parseId((await params).id, 'User');
    if (!parsedId.ok) return parsedId.response;
    const { id } = parsedId;

    // `id` is a profiles.id (it is what the UPDATE below filters on), so this
    // guard has to compare against the caller's PROFILE id. Against `user.id`
    // it could never match, and the only admin could lock themselves out.
    if (id === profileId) {
      return Response.json({ error: 'You cannot deactivate your own account' }, { status: 400 });
    }

    const supabase = await createTypedClient();

    const { error, status } = await keepAnActiveAdmin(
      { removesAdmin: true, isOnlyAdmin: () => isOnlyActiveAdmin(supabase, id) },
      () =>
        supabase
          .from('profiles')
          .update({ is_active: false, deleted_at: new Date().toISOString() })
          .eq('id', id)
          .select('id')
          .single(),
      (update) => saveWithAccountBan(id, false, update)
    );
    if (error) return Response.json({ error }, { status });

    return Response.json({ success: true }, { status: 200 });
  } catch (error) {
    logger.error('Error deactivating user:', error);
    return Response.json({ error: 'Internal server error' }, { status: 500 });
  }
}
