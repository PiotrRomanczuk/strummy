// Gate: a table created in public by a new migration without, in the same file,
// `enable row level security`, a policy and a revoke from anon. Supabase grants
// anon and authenticated every privilege on a new public table; RLS with a policy
// is what limits rows, and the revoke closes the table to signed-out callers.
// Partitions count as tables (the parent's policies do not protect a direct query
// to a partition); for them the policy is optional, RLS without one denies all.
// Only files above GATE_CUTOFF (merged migrations are immutable). One item per
// missing piece: `<file>: public.<table>: <missing>`.
import { readText } from './lib.mjs';
import { IDENT, QNAME, parseName, parseRevoke, readOptOuts, resolveName } from './sql-clauses.mjs';
import { eachCommand, newMigrations, scanSql } from './sql-scan.mjs';

const CREATE_TABLE = new RegExp(
  '^\\s*create\\s+(?:(?:global|local)\\s+)?(?:(temp|temporary|unlogged)\\s+)?table\\s+' +
    `(?:if\\s+not\\s+exists\\s+)?(${QNAME})(\\s+partition\\s+of\\b)?`,
  'i'
);
const ALTER_TABLE = new RegExp(
  `^\\s*alter\\s+table\\s+(?:if\\s+exists\\s+)?(?:only\\s+)?(${QNAME})([\\s\\S]*)$`,
  'i'
);
const ENABLE_RLS = /\benable\s+row\s+level\s+security\b/i;
const ATTACH = new RegExp(`^\\s*(?:\\*\\s*)?attach\\s+partition\\s+(${QNAME})`, 'i');
const POLICY = new RegExp(`^\\s*create\\s+policy\\s+${IDENT}\\s+on\\s+(${QNAME})`, 'i');

const keyOf = ({ schema, name }) => `${schema}.${name}`;

function recordRevoke(facts, text, index, schema) {
  const revoke = parseRevoke(text);
  if (revoke?.kind !== 'table' || !revoke.grantees.includes('anon')) return;
  // A column-level revoke (`select (a) on t`) leaves the table privileges in place.
  if (revoke.privileges.includes('(')) return;
  revoke.names.forEach((name) => facts.anon.add(keyOf(resolveName(name, schema))));
  if (revoke.schemas?.includes('public')) facts.anonAll.push(index);
}

/** Records what one command does to a table: create, attach as a partition, RLS, policy, revoke. */
function record(facts, text, index, schema) {
  const at = (raw) => keyOf(resolveName(parseName(raw), schema));
  const create = CREATE_TABLE.exec(text);
  // A partition (`partition of`, or created and then attached) is still a table of its own.
  if (create && !/^temp/i.test(create[1] ?? '')) {
    const table = { ...resolveName(parseName(create[2]), schema), index };
    if (create[3]) facts.partitions.add(keyOf(table));
    if (!facts.created.has(keyOf(table))) facts.created.set(keyOf(table), table);
  }
  const alter = ALTER_TABLE.exec(text);
  if (alter && ENABLE_RLS.test(alter[2])) facts.rls.add(at(alter[1]));
  const attach = alter ? ATTACH.exec(alter[2]) : null;
  if (attach) facts.partitions.add(at(attach[1]));
  const policy = POLICY.exec(text);
  if (policy) facts.policy.add(at(policy[1]));
  recordRevoke(facts, text, index, schema);
}

/** Missing pieces of each public table the file creates, as gate items. */
export function rlsViolations(file, sql) {
  const { statements, comments } = scanSql(sql);
  const optOut = readOptOuts(comments, 'rls-gate', 'table');
  if (optOut.isFileSkipped) return [];
  const facts = {
    created: new Map(),
    partitions: new Set(),
    rls: new Set(),
    policy: new Set(),
    anon: new Set(),
    anonAll: [],
  };
  eachCommand(statements, (text, index, schema) => record(facts, text, index, schema));
  const items = [];
  for (const [key, table] of facts.created) {
    if (table.schema !== 'public' || optOut.isSkipped(table)) continue;
    // `on all tables in schema` only reaches tables that exist when it runs.
    const isRevoked = facts.anon.has(key) || facts.anonAll.some((index) => index > table.index);
    if (!facts.rls.has(key)) items.push(`${file}: ${key}: no enable row level security`);
    if (!facts.policy.has(key) && !facts.partitions.has(key))
      items.push(`${file}: ${key}: no policy`);
    if (!isRevoked) items.push(`${file}: ${key}: no revoke from anon`);
  }
  return items;
}

const gate = {
  id: 'migration-rls',
  title: 'new migration tables without RLS, a policy or a revoke from anon',
  why: 'A table created in public must, in the same migration, get `alter table ... enable row level security`, at least one `create policy ... on` it and `revoke ... on <table> from anon` (or `on all tables in schema public` after it). Partitions need RLS and the revoke too, the policy is optional for them; temp tables are not checked. Only migrations above GATE_CUTOFF in gates/sql-scan.mjs are read. Opt out with a comment: `-- rls-gate: skip-table <name> <reason>` or `-- rls-gate: skip <reason>` for the file (details: scripts/ci/README.md, "Migration gates").',
  collect(repoRoot) {
    const items = [];
    for (const file of newMigrations(repoRoot)) {
      items.push(...rlsViolations(file, readText(repoRoot, file)));
    }
    return items.sort();
  },
};

export default gate;
