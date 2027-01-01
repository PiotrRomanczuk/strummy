import * as z from 'zod';

/** How many people one page of the users list shows (OpenProject #2827). */
export const USERS_PAGE_SIZE = 50;

/** Hard cap on one page, whatever the caller asks for. */
export const USERS_MAX_PAGE_SIZE = 200;

/** Page number ≥ 1 and page size in 1..USERS_MAX_PAGE_SIZE, whatever came in. */
export function clampUsersPage(page: number, pageSize: number): { page: number; pageSize: number } {
  return {
    page: Math.max(1, Math.floor(page) || 1),
    pageSize: Math.min(USERS_MAX_PAGE_SIZE, Math.max(1, Math.floor(pageSize) || 1)),
  };
}

/** Role filter values of the users list; `shadow` = never invited/claimed. */
export const USERS_LIST_ROLES = ['admin', 'teacher', 'student', 'parent', 'shadow'] as const;
export type UsersListRole = (typeof USERS_LIST_ROLES)[number];

/** The `profiles` flag each role filter matches on. */
export const USERS_LIST_ROLE_COLUMN = {
  admin: 'is_admin',
  teacher: 'is_teacher',
  student: 'is_student',
  parent: 'is_parent',
  shadow: 'is_shadow',
} as const satisfies Record<UsersListRole, string>;

/** Column for a role filter value; undefined (no filter) for anything unknown. */
export function usersListRoleColumn(role: string | undefined) {
  return (USERS_LIST_ROLES as readonly string[]).includes(role ?? '')
    ? USERS_LIST_ROLE_COLUMN[role as UsersListRole]
    : undefined;
}

const first = (value: unknown) => (Array.isArray(value) ? value[0] : value);
const blankToUndefined = (value: unknown) => {
  const one = first(value);
  return typeof one === 'string' && one.trim() === '' ? undefined : one;
};
const optionalText = z.preprocess(
  blankToUndefined,
  z.string().trim().max(120).optional().catch(undefined)
);

/**
 * The users list address (`/dashboard/users?role=parent&search=ann&page=2`) as a
 * typed filter. A value that does not fit is dropped rather than failing the
 * page: a stale or hand-edited link still shows the list.
 */
export const UsersListParamsSchema = z.object({
  search: optionalText,
  role: z.preprocess(blankToUndefined, z.enum(USERS_LIST_ROLES).optional().catch(undefined)),
  studentStatus: optionalText,
  active: z.preprocess(blankToUndefined, z.enum(['true', 'false']).optional().catch(undefined)),
  page: z.preprocess(first, z.coerce.number().int().min(1).max(10_000).catch(1)),
});

export type UsersListParams = z.infer<typeof UsersListParamsSchema>;

/** Parses the page's search params; never throws. */
export function parseUsersListParams(
  params: Record<string, string | string[] | undefined>
): UsersListParams {
  return UsersListParamsSchema.parse(params);
}

const wholeNumber = (min: number, max: number, fallback: number) =>
  z
    .string()
    .regex(/^\d{1,9}$/)
    .transform(Number)
    .pipe(z.number().min(min).max(max))
    .optional()
    .transform((value) => value ?? fallback);

/**
 * `limit` / `offset` of GET /api/users: plain non-negative whole numbers, a page
 * of 1..USERS_MAX_PAGE_SIZE rows. Unlike the page address above, an API caller
 * who sends a value that does not fit is refused (400), not silently corrected.
 */
export const UsersApiPagingSchema = z.object({
  limit: wholeNumber(1, USERS_MAX_PAGE_SIZE, USERS_PAGE_SIZE),
  offset: wholeNumber(0, 1_000_000, 0),
});
