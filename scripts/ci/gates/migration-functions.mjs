// Facts about the functions in schema public, from every top-level migration in
// version order. Not a gate. Overloads share their name (as in migration-definer).
import { readText, trackedFiles } from './lib.mjs';
import { QNAME, parseName, resolveName, splitTopLevel } from './sql-clauses.mjs';
import { eachCommand, scanSql } from './sql-scan.mjs';

const MIGRATION = /^supabase\/migrations\/\d{14}_[^/]+\.sql$/;
const CREATE_FUNCTION = new RegExp(
  `^\\s*create\\s+(?:or\\s+replace\\s+)?function\\s+(${QNAME})\\s*\\(`,
  'i'
);
const DROP_FUNCTION = /^\s*drop\s+(?:function|routine)\s+(?:if\s+exists\s+)?([\s\S]*)$/i;
const SECURITY = /\bsecurity\s+(definer|invoker)\b/gi;
const TRIGGER = /\breturns\s+(?:event_)?trigger\b/i;

function readCreate(text, schema) {
  const create = CREATE_FUNCTION.exec(text);
  if (!create) return null;
  const fn = resolveName(parseName(create[1]), schema);
  const security = [...text.matchAll(SECURITY)].pop()?.[1].toLowerCase();
  return { ...fn, isDefiner: security === 'definer', isTrigger: TRIGGER.test(text) };
}

function readDrops(text, schema) {
  const drop = DROP_FUNCTION.exec(text);
  if (!drop) return [];
  return splitTopLevel(drop[1])
    .map(parseName)
    .filter(Boolean)
    .map((name) => resolveName(name, schema));
}

/** Tracked top-level migration files, in version order. */
export const allMigrations = (repoRoot) =>
  trackedFiles(repoRoot).filter((file) => MIGRATION.test(file));

/**
 * `defined`: last definition of each public function name that no later `drop`
 * removed. `dropped`: the last definition of names a `drop` removed (an overload
 * may live on, so the caller can still ask). Triggers are in both maps; filter them.
 */
export function publicFunctions(repoRoot, files = allMigrations(repoRoot)) {
  const defined = new Map();
  const dropped = new Map();
  for (const file of files) {
    const { statements } = scanSql(readText(repoRoot, file));
    eachCommand(statements, (text, _index, schema) => {
      const created = readCreate(text, schema);
      if (created?.schema === 'public') {
        defined.set(created.name, created);
        dropped.delete(created.name);
      }
      for (const gone of readDrops(text, schema)) {
        if (gone.schema !== 'public' || !defined.has(gone.name)) continue;
        dropped.set(gone.name, defined.get(gone.name));
        defined.delete(gone.name);
      }
    });
  }
  return { defined, dropped };
}
