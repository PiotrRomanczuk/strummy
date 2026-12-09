import { createClient } from '@/lib/supabase/server';
import { logger } from '@/lib/logger';

import {
  actorRoleOf,
  eventParamsOf,
  isNoise,
  targetOf,
  type AuditActor,
  type AuditActorRole,
  type AuditEventKey,
  type AuditEventParams,
} from './admin-audit.helpers';

export type {
  AuditActorRole,
  AuditEventKey,
  AuditEventParams,
  AuditRoleFlag,
} from './admin-audit.helpers';

/**
 * Recent `audit_log` rows for the admin dashboard, minus timestamp-only touches.
 *
 * Runs on the caller's session client, so RLS decides the scope: an admin
 * reads every row (`audit_log_select_admin`), anyone else only the rows they
 * acted in (`audit_log_select_own`), an anonymous caller nothing.
 */

/** @deprecated Legacy three-way label (every non-admin person is `teacher`). Use `actorRole`. */
export type AuditRole = 'admin' | 'teacher' | 'system';

export type AuditEntry = {
  id: string;
  at: string;
  /** Who acted, from the actor's profile flags (`system` = no actor). */
  actorRole: AuditActorRole;
  /** Actor's full name or e-mail; `null` for `system`. */
  actorName: string | null;
  /** Stable key for translation, `<entity>.<action>`. */
  eventKey: AuditEventKey;
  params: AuditEventParams;
  /** @deprecated Use `actorRole`. */
  role: AuditRole;
  /** @deprecated English fallback; use `actorName`. */
  who: string;
  /** @deprecated English sentence part; use `eventKey`. */
  verb: string;
  /** @deprecated English sentence part; use `eventKey` + `params.target`. */
  object: string;
};

type Json = Record<string, unknown> | null;

const VERBS: Record<string, string> = {
  created: 'created',
  deleted: 'deleted',
  updated: 'updated',
  role_changed: 'changed the role of',
  status_changed: 'changed the status of',
};

const ACTOR_COLUMNS = 'full_name, email, is_admin, is_teacher, is_student, is_parent';

/** "lesson “Barre chords”" — the entity type plus whatever name the change carries. */
const describeObject = (entity: string, changes: Json): string => {
  const name = targetOf(changes);
  const label = entity.replace(/_/g, ' ');
  return name ? `${label} “${name}”` : label;
};

export async function getRecentAudit(limit = 7): Promise<AuditEntry[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('audit_log')
    .select(
      `id, entity_type, action, changes, created_at, actor:profiles!audit_log_actor_id_fkey(${ACTOR_COLUMNS})`
    )
    .order('created_at', { ascending: false })
    .limit(60);
  if (error) {
    logger.warn('[admin-audit] query error', { error: error.message });
    return [];
  }
  return (data ?? [])
    .filter((r) => !isNoise(r.action, r.changes as Json))
    .slice(0, limit)
    .map((r) => {
      const actor = (Array.isArray(r.actor) ? r.actor[0] : r.actor) as AuditActor;
      const changes = r.changes as Json;
      const actorRole = actorRoleOf(actor);
      const actorName = actor ? (actor.full_name ?? actor.email ?? null) : null;
      return {
        id: r.id,
        at: r.created_at,
        actorRole,
        actorName,
        eventKey: `${r.entity_type}.${r.action}` as AuditEventKey,
        params: eventParamsOf(r.action, changes),
        role: !actor ? 'system' : actor.is_admin ? 'admin' : 'teacher',
        who: actor ? (actorName ?? 'someone') : 'system',
        verb: VERBS[r.action] ?? r.action,
        object: describeObject(r.entity_type, changes),
      };
    });
}
