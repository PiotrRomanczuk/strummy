import { createClient } from '@/lib/supabase/server';
import { logger } from '@/lib/logger';

import {
  actorRoleOf,
  eventParamsOf,
  isNoise,
  targetOf,
  type AuditAction,
  type AuditActor,
  type AuditActorRole,
  type AuditEntity,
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
 * Recent `audit_log` rows for the admin dashboard, minus those that say nothing
 * (`isNoise`), each with the name of the record it is about.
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
type Client = Awaited<ReturnType<typeof createClient>>;
type AuditRow = {
  id: string;
  entity_type: AuditEntity;
  entity_id: string;
  action: AuditAction;
  actor_id: string | null;
  changes: Json;
  created_at: string;
  actor: AuditActor | AuditActor[];
};

const VERBS: Record<string, string> = {
  created: 'created',
  deleted: 'deleted',
  updated: 'updated',
  role_changed: 'changed the role of',
  status_changed: 'changed the status of',
};

const ACTOR_COLUMNS = 'full_name, email, is_admin, is_teacher, is_student, is_parent';
const COLUMNS = `id, entity_type, entity_id, action, actor_id, changes, created_at, actor:profiles!audit_log_actor_id_fkey(${ACTOR_COLUMNS})`;

/** Every sign-in leaves a row that is not shown, so the shown ones can lie far back. */
const ROWS_PER_READ = 60;
const MAX_ROWS_READ = 600;

/** An edit keeps only the changed columns; the record's name is read from here. */
const NAMED_IN: Partial<Record<AuditEntity, { table: string; columns: string }>> = {
  profile: { table: 'profiles', columns: 'id, full_name, email' },
  lesson: { table: 'lessons', columns: 'id, title' },
  assignment: { table: 'assignments', columns: 'id, title' },
  song: { table: 'songs', columns: 'id, title' },
};

async function readRows(supabase: Client, limit: number): Promise<AuditRow[]> {
  const shown: AuditRow[] = [];
  for (let from = 0; from < MAX_ROWS_READ && shown.length < limit; from += ROWS_PER_READ) {
    const { data, error } = await supabase
      .from('audit_log')
      .select(COLUMNS)
      .order('created_at', { ascending: false })
      .order('id')
      .range(from, from + ROWS_PER_READ - 1);
    if (error) {
      logger.warn('[admin-audit] query error', { error: error.message });
      break;
    }
    const rows = (data ?? []) as AuditRow[];
    shown.push(...rows.filter((r) => !isNoise(r.action, r.changes, r.actor_id !== null)));
    if (rows.length < ROWS_PER_READ) break;
  }
  return shown.slice(0, limit);
}

const recordKey = (entity: string, id: string) => `${entity}:${id}`;

/** Names by record, for the rows that do not carry one. */
async function readNames(supabase: Client, rows: AuditRow[]): Promise<Map<string, string>> {
  const names = new Map<string, string>();
  const readFrom = async (
    entity: string,
    { table, columns }: { table: string; columns: string }
  ) => {
    const nameless = rows.filter((r) => r.entity_type === entity && !targetOf(r.changes));
    if (nameless.length === 0) return;
    const ids = nameless.map((r) => r.entity_id);
    const { data, error } = await supabase.from(table).select(columns).in('id', ids);
    if (error) logger.warn('[admin-audit] name lookup error', { table, error: error.message });
    for (const record of (data ?? []) as unknown as Array<{ id: string }>) {
      const name = targetOf(record);
      if (name) names.set(recordKey(entity, record.id), name);
    }
  };
  await Promise.all(Object.entries(NAMED_IN).map(([entity, source]) => readFrom(entity, source)));
  return names;
}

/** "lesson “Barre chords”" — the entity type plus the record's name, when there is one. */
const describeObject = (entity: string, name: string | null): string => {
  const label = entity.replace(/_/g, ' ');
  return name ? `${label} “${name}”` : label;
};

function toEntry(r: AuditRow, name: string | null): AuditEntry {
  const actor = Array.isArray(r.actor) ? r.actor[0] : r.actor;
  const actorName = actor ? (actor.full_name ?? actor.email ?? null) : null;
  const params = eventParamsOf(r.action, r.changes);
  const target = params.target ?? name;
  return {
    id: r.id,
    at: r.created_at,
    actorRole: actorRoleOf(actor),
    actorName,
    eventKey: `${r.entity_type}.${r.action}`,
    params: { ...params, target },
    role: !actor ? 'system' : actor.is_admin ? 'admin' : 'teacher',
    who: actor ? (actorName ?? 'someone') : 'system',
    verb: VERBS[r.action] ?? r.action,
    object: describeObject(r.entity_type, target),
  };
}

export async function getRecentAudit(limit = 7): Promise<AuditEntry[]> {
  const supabase = await createClient();
  const rows = await readRows(supabase, limit);
  const names = await readNames(supabase, rows);
  return rows.map((r) => toEntry(r, names.get(recordKey(r.entity_type, r.entity_id)) ?? null));
}
