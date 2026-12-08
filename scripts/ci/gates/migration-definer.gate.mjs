// Gate: a `security definer` function defined by a new migration without
// `set search_path` in its definition, or without revokes from PUBLIC and anon
// in the same file. A definer function runs with its owner's rights: an unpinned
// search_path lets a caller's objects shadow what it calls, and Postgres grants
// EXECUTE to PUBLIC (Supabase also to anon) on every new function. Only the last
// definition of a name in the file counts; overloads share their name. Only files
// above GATE_CUTOFF. One item per missing piece: `<file>: <schema.name>: <missing>`.
import { readText } from './lib.mjs';
import { QNAME, parseName, parseRevoke, readOptOuts, resolveName } from './sql-clauses.mjs';
import { eachCommand, newMigrations, scanSql } from './sql-scan.mjs';

const CREATE_FUNCTION = new RegExp(
  `^\\s*create\\s+(?:or\\s+replace\\s+)?function\\s+(${QNAME})\\s*\\(`,
  'i'
);
const SECURITY = /\bsecurity\s+(definer|invoker)\b/gi;
const SEARCH_PATH = /\bset\s+search_path\b/i;
const TRIGGER = /\breturns\s+(?:event_)?trigger\b/i;
const FUNCTION_KINDS = new Set(['function', 'routine']);
const GRANTEES = ['public', 'anon'];

const keyOf = ({ schema, name }) => `${schema}.${name}`;

/** A definition replaces an earlier one of the same name. Bodies are blanked, so only the header counts. */
function recordDefinition(facts, text, index, schema) {
  const create = CREATE_FUNCTION.exec(text);
  if (!create) return;
  const fn = resolveName(parseName(create[1]), schema);
  const security = [...text.matchAll(SECURITY)].pop()?.[1].toLowerCase();
  facts.defined.set(keyOf(fn), {
    ...fn,
    index,
    isDefiner: security === 'definer',
    hasSearchPath: SEARCH_PATH.test(text),
    isTrigger: TRIGGER.test(text),
  });
}

function recordRevoke(facts, text, index, schema) {
  const revoke = parseRevoke(text);
  if (!revoke || !FUNCTION_KINDS.has(revoke.kind)) return;
  for (const grantee of revoke.grantees.filter((g) => GRANTEES.includes(g))) {
    revoke.names.forEach((name) =>
      facts.revoked.add(`${keyOf(resolveName(name, schema))} ${grantee}`)
    );
    if (revoke.schemas) facts.revokedAll.push({ index, grantee, schemas: revoke.schemas });
  }
}

/** `on all functions in schema` only reaches functions that exist when it runs. */
const isRevoked = (facts, fn, grantee) =>
  facts.revoked.has(`${keyOf(fn)} ${grantee}`) ||
  facts.revokedAll.some(
    (r) => r.grantee === grantee && r.index > fn.index && r.schemas.includes(fn.schema)
  );

/** Missing pieces of each security definer function the file defines, as gate items. */
export function definerViolations(file, sql) {
  const { statements, comments } = scanSql(sql);
  const optOut = readOptOuts(comments, 'definer-gate', 'function');
  if (optOut.isFileSkipped) return [];
  const facts = { defined: new Map(), revoked: new Set(), revokedAll: [] };
  eachCommand(statements, (text, index, schema) => {
    recordDefinition(facts, text, index, schema);
    recordRevoke(facts, text, index, schema);
  });
  const items = [];
  for (const [key, fn] of facts.defined) {
    if (!fn.isDefiner || optOut.isSkipped(fn)) continue;
    if (!fn.hasSearchPath) items.push(`${file}: ${key}: no search_path in definition`);
    if (fn.isTrigger) continue; // a trigger function cannot be called directly
    for (const grantee of GRANTEES) {
      if (!isRevoked(facts, fn, grantee)) items.push(`${file}: ${key}: no revoke from ${grantee}`);
    }
  }
  return items;
}

const gate = {
  id: 'migration-definer',
  title: 'new security definer functions without search_path or revokes from public and anon',
  why: 'A security definer function needs `set search_path = ...` in its create statement (a later `alter function ... set search_path` does not count) and, in the same migration, `revoke ... on function <name> from public` and `... from anon` (a list, or `on all functions in schema` after it). Trigger functions (returns trigger) cannot be called directly, so they are checked for search_path only. Only the last definition of a name counts; overloads are told apart by name only. Only migrations above GATE_CUTOFF in gates/sql-scan.mjs are read. Opt out with a comment: `-- definer-gate: skip-function <name> <reason>` or `-- definer-gate: skip <reason>` for the file.',
  collect(repoRoot) {
    const items = [];
    for (const file of newMigrations(repoRoot)) {
      items.push(...definerViolations(file, readText(repoRoot, file)));
    }
    return items.sort();
  },
};

export default gate;
