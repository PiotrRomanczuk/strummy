import { createClient } from '@/lib/supabase/server';
import { containsPattern } from '@/lib/supabase/filter-pattern';
import { maskShadowEmail } from '@/lib/auth/shadow-email';
import { logger } from '@/lib/logger';
import { getTeacherStudentIds } from '@/lib/services/teacher-students';
import { loadNextLessons, loadSignedIn } from '@/lib/services/users-list-enrichment';
import {
  clampUsersPage,
  USERS_MAX_PAGE_SIZE,
  USERS_PAGE_SIZE,
  usersListRoleColumn,
} from '@/schemas/UsersListParamsSchema';

export type UserListRow = {
  id: string;
  fullName: string | null;
  email: string | null;
  isAdmin: boolean;
  isTeacher: boolean;
  isStudent: boolean;
  isShadow: boolean;
  isActive: boolean;
  inviteEmail: string | null;
  studentStatus: string;
  createdAt: string | null;
  /**
   * Whether this person has ever signed in. NOT the same as `!isShadow`:
   * sending an invite creates the auth user and clears is_shadow while the
   * student is still unclaimed, which is what made an expired invite
   * unrecoverable (the invite button keyed off is_shadow and vanished).
   */
  hasSignedIn: boolean;
  /** `profiles.skill_level` (beginner / intermediate / advanced), null when unset. */
  skillLevel: string | null;
  /** Earliest upcoming SCHEDULED lesson: with the viewing teacher, or (admin) with anyone. */
  nextLessonAt: string | null;
};

export type UserListFilters = {
  search?: string;
  role?: string;
  studentStatus?: string;
  active?: string;
};

export type UserListScope = {
  /**
   * The caller's PROFILE id (profiles.id), not their auth id. Every use below
   * is profile-id space — the own-row lookup, the teacher's student ids and
   * lessons.teacher_id — and passing an auth id here silently returns an
   * empty list. Named profileId deliberately: the previous `userId` read as either.
   */
  profileId: string;
  isAdmin: boolean;
  isTeacher: boolean;
  isStudent: boolean;
};

/** One page of the list plus how many people match the filters in total. */
export type UserListPage = { users: UserListRow[]; total: number; page: number; pageSize: number };

const SELECT =
  'id, email, full_name, is_admin, is_teacher, is_student, is_shadow, is_active, invite_email, student_status, created_at, skill_level';

type Row = {
  id: string;
  email: string | null;
  full_name: string | null;
  is_admin: boolean | null;
  is_teacher: boolean | null;
  is_student: boolean | null;
  is_shadow: boolean | null;
  is_active: boolean | null;
  invite_email: string | null;
  student_status: string | null;
  created_at: string | null;
  skill_level?: string | null;
};

const toRow = (r: Row, signedIn: Set<string>, next: Map<string, string>): UserListRow => ({
  id: r.id,
  fullName: r.full_name,
  email: maskShadowEmail(r.email ?? ''),
  isAdmin: r.is_admin ?? false,
  isTeacher: r.is_teacher ?? false,
  isStudent: r.is_student ?? false,
  isShadow: r.is_shadow ?? false,
  isActive: r.is_active ?? true,
  inviteEmail: r.invite_email,
  studentStatus: r.student_status ?? 'active',
  createdAt: r.created_at,
  hasSignedIn: signedIn.has(r.id),
  skillLevel: r.skill_level ?? null,
  nextLessonAt: next.get(r.id) ?? null,
});

const emptyPage = (page: number, pageSize: number): UserListPage => ({
  users: [],
  total: 0,
  page,
  pageSize,
});

/**
 * A student-only caller sees just their own row. They are signed in by
 * definition, and the sign-in helper refuses non-teachers anyway.
 */
async function getOwnRowPage(
  supabase: Awaited<ReturnType<typeof createClient>>,
  profileId: string,
  pageSize: number
): Promise<UserListPage> {
  const { data, error } = await supabase
    .from('profiles')
    .select(SELECT)
    .eq('id', profileId)
    .single();
  if (error || !data) return emptyPage(1, pageSize);
  const own = data as Row;
  return { users: [toRow(own, new Set([own.id]), new Map())], total: 1, page: 1, pageSize };
}

/**
 * Role-scoped, paged Profile list for the users surface (SSR, RLS-bound).
 * - student-only → just their own row
 * - teacher (non-admin) → their active teacher_student_links (inactive hidden by RLS)
 * - admin → all (RLS bypass via is_admin())
 * `active='false'` reveals deactivated rows (admin only, by RLS).
 * Constant query count per page: links (teacher) + profiles with count, then
 * sign-in state and next lessons for the page's ids in parallel.
 */
export async function getUsersPage(
  scope: UserListScope,
  filters: UserListFilters = {},
  requestedPage = 1,
  requestedSize = USERS_PAGE_SIZE
): Promise<UserListPage> {
  const { page, pageSize } = clampUsersPage(requestedPage, requestedSize);
  const supabase = await createClient();

  if (scope.isStudent && !scope.isAdmin && !scope.isTeacher) {
    return getOwnRowPage(supabase, scope.profileId, pageSize);
  }

  let allowedStudentIds: string[] | null = null;
  if (scope.isTeacher && !scope.isAdmin) {
    // Own students = active teacher_student_links (via the teacher_students
    // view), so a student appears as soon as they are added, before any lesson.
    allowedStudentIds = await getTeacherStudentIds(supabase, scope.profileId);
    if (allowedStudentIds.length === 0) return emptyPage(page, pageSize);
  }

  let query = supabase.from('profiles').select(SELECT, { count: 'exact' });
  if (allowedStudentIds !== null) query = query.in('id', allowedStudentIds);
  if (filters.search) {
    const pattern = containsPattern(filters.search);
    query = query.or(`email.ilike.${pattern},full_name.ilike.${pattern}`);
  }
  const roleColumn = usersListRoleColumn(filters.role);
  if (roleColumn) query = query.eq(roleColumn, true);
  if (filters.studentStatus && filters.studentStatus !== 'all') {
    query = query.eq('student_status', filters.studentStatus);
  }
  if (filters.active === 'true' || filters.active === 'false') {
    query = query.eq('is_active', filters.active === 'true');
  }

  const from = (page - 1) * pageSize;
  const { data, error, count } = await query
    .order('created_at', { ascending: false })
    .order('id', { ascending: true })
    .range(from, from + pageSize - 1);

  if (error) {
    logger.warn('[users-list-queries] list error', { error: error.message, code: error.code });
    return emptyPage(page, pageSize);
  }

  const rows = (data ?? []) as Row[];
  const ids = rows.map((r) => r.id);
  const [signedIn, next] = await Promise.all([
    loadSignedIn(supabase, ids),
    loadNextLessons(supabase, ids, scope),
  ]);
  const users = rows.map((r) => toRow(r, signedIn, next));
  return { users, total: count ?? users.length, page, pageSize };
}

/**
 * First 200 rows as a flat array — the shape `UsersList` takes today. Kept
 * until the list renders pages and `total` (OpenProject #2827, step 5); new
 * callers use {@link getUsersPage}.
 */
export async function getUsersList(
  scope: UserListScope,
  filters: UserListFilters = {}
): Promise<UserListRow[]> {
  return (await getUsersPage(scope, filters, 1, USERS_MAX_PAGE_SIZE)).users;
}
