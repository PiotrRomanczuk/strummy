import type { Database } from '@/types/database.types';

/**
 * Pure helpers behind `getRecentAudit`: who acted (from the actor's profile
 * flags), which event it was (a stable key the UI translates) and the few
 * values the sentence needs. No English is composed here except the legacy
 * `verb` / `object` fields kept for the current card.
 */

type Json = Record<string, unknown> | null;

export type AuditAction = Database['public']['Enums']['audit_action'];
export type AuditEntity = Database['public']['Enums']['audit_entity'];

/** Stable event key, `<entity>.<action>` — e.g. `profile.role_changed`, `lesson.cancelled`. */
export type AuditEventKey = `${AuditEntity}.${AuditAction}`;

/**
 * Who acted, read from the actor's profile. Precedence when a profile holds
 * several roles: admin → teacher → student → parent. `other` is a person with
 * none of those flags; `system` is a row without an actor (trigger, cron,
 * service role, or an actor whose profile was deleted).
 */
export type AuditActorRole = 'admin' | 'teacher' | 'student' | 'parent' | 'other' | 'system';

/** A role flag that a `profile.role_changed` row switched on or off. */
export type AuditRoleFlag = 'admin' | 'teacher' | 'student' | 'parent';

export type AuditEventParams = {
  /** Name of the changed record (title, full name, e-mail or name), `null` when the row has none. */
  target: string | null;
  /** Status before / after, for `*.status_changed`, `lesson.cancelled`, `lesson.completed`. */
  fromStatus?: string;
  toStatus?: string;
  /** For `profile.role_changed`: each role flag that changed. */
  roleChanges?: Array<{ role: AuditRoleFlag; isGranted: boolean }>;
};

export type AuditActor = {
  full_name: string | null;
  email: string | null;
  is_admin: boolean | null;
  is_teacher: boolean | null;
  is_student: boolean | null;
  is_parent: boolean | null;
} | null;

export function actorRoleOf(actor: AuditActor): AuditActorRole {
  if (!actor) return 'system';
  if (actor.is_admin) return 'admin';
  if (actor.is_teacher) return 'teacher';
  if (actor.is_student) return 'student';
  if (actor.is_parent) return 'parent';
  return 'other';
}

const asObject = (v: unknown): Json =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

const pick = (o: Json, keys: string[]) => {
  for (const k of keys) if (o && typeof o[k] === 'string' && o[k]) return o[k] as string;
  return null;
};

/** The record's name: from a full-row insert/delete or from the `new` side of a delta. */
export const targetOf = (changes: Json): string | null => {
  const flat = { ...(changes ?? {}), ...(asObject(changes?.new) ?? {}) };
  return pick(flat, ['title', 'full_name', 'email', 'name']);
};

const ROLE_FLAGS: Array<[string, AuditRoleFlag]> = [
  ['is_admin', 'admin'],
  ['is_teacher', 'teacher'],
  ['is_student', 'student'],
  ['is_parent', 'parent'],
];

export function eventParamsOf(action: AuditAction, changes: Json): AuditEventParams {
  const params: AuditEventParams = { target: targetOf(changes) };
  const before = asObject(changes?.old);
  const after = asObject(changes?.new);
  if (typeof after?.status === 'string') {
    params.toStatus = after.status;
    if (typeof before?.status === 'string') params.fromStatus = before.status;
  }
  if (action === 'role_changed' && after) {
    params.roleChanges = ROLE_FLAGS.filter(([col]) => typeof after[col] === 'boolean').map(
      ([col, role]) => ({ role, isGranted: after[col] === true })
    );
  }
  return params;
}

/** Counters the app itself moves at every sign-in. */
const SIGN_IN_COUNTERS = ['failed_login_attempts', 'locked_until'];

/**
 * An `updated` row not worth showing: nothing but `updated_at` moved or, with
 * nobody behind it, the sign-in counters. An admin who unlocks an account
 * moves the same counters, and that is shown. Both sides count: an emptied
 * field is only in `old`.
 */
export const isNoise = (action: string, changes: Json, hasActor = true) => {
  if (action !== 'updated') return false;
  const columns = [changes?.old, changes?.new].flatMap((side) => Object.keys(asObject(side) ?? {}));
  const silent = hasActor ? ['updated_at'] : ['updated_at', ...SIGN_IN_COUNTERS];
  return columns.every((column) => silent.includes(column));
};
