// Identifiers and the clauses the migration gates read (REVOKE, SET search_path,
// opt-out comments). Not a gate. Input is statement text from sql-scan.mjs, so
// comments, strings and dollar-quoted bodies are already blanked.

/** One identifier: "quoted" (case kept, "" = ") or bare (folded to lower case). */
export const IDENT = '(?:"(?:[^"]|"")+"|[A-Za-z_\\u0080-\\uffff][\\w$\\u0080-\\uffff]*)';
/** An identifier with an optional schema: `x`, `public.x`, `"S"."X"`. */
export const QNAME = `${IDENT}(?:\\s*\\.\\s*${IDENT})?`;
const QNAME_PARTS = new RegExp(`^(${IDENT})(?:\\s*\\.\\s*(${IDENT}))?`);

export const normIdent = (id) =>
  id.startsWith('"') ? id.slice(1, -1).replace(/""/g, '"') : id.toLowerCase();

/** { schema, name } of the name at the start of `text`; schema null when unqualified. */
export function parseName(text) {
  const match = QNAME_PARTS.exec(text.trim());
  if (!match) return null;
  if (!match[2]) return { schema: null, name: normIdent(match[1]) };
  return { schema: normIdent(match[1]), name: normIdent(match[2]) };
}

/** The name with its schema filled in: an unqualified name lands in `schema`. */
export const resolveName = (name, schema) => ({ schema: name.schema ?? schema, name: name.name });

/** Splits on commas outside parentheses and double quotes. */
export function splitTopLevel(text) {
  const parts = [''];
  let depth = 0;
  let isQuoted = false;
  for (const c of text) {
    if (c === '"') isQuoted = !isQuoted;
    if (!isQuoted && c === '(') depth += 1;
    if (!isQuoted && c === ')') depth -= 1;
    if (c === ',' && depth === 0 && !isQuoted) parts.push('');
    else parts[parts.length - 1] += c;
  }
  return parts.map((part) => part.trim()).filter(Boolean);
}

/**
 * Schema an unqualified name lands in after `SET search_path = <value>`: the
 * first entry other than "$user"; '' when there is none. RESET / DEFAULT = public.
 */
export function schemaOfSearchPath(value, command) {
  if (/^\s*reset/i.test(command) || /^\s*default\s*$/i.test(value)) return 'public';
  for (const part of splitTopLevel(value)) {
    const entry = part.startsWith("'") ? part.slice(1, -1).trim() : normIdent(part);
    if (entry && entry !== '$user') return entry;
  }
  return '';
}

const REVOKE =
  /^\s*revoke\s+(?!grant\s+option\s+for\b)([\s\S]*?)\son\s+([\s\S]*?)\sfrom\s+([\s\S]*)$/i;
const ALL_IN_SCHEMA =
  /^all\s+(tables|functions|procedures|routines|sequences)\s+in\s+schema\s+([\s\S]+)$/i;
const OBJECT_KIND =
  /^(table|function|procedure|routine|sequence|schema|type|domain|database|language|tablespace|foreign|large|parameter)\s+([\s\S]+)$/i;
const REVOKE_TAIL = /\s+(?:granted\s+by\b[\s\S]*|cascade|restrict)\s*$/i;

/**
 * A REVOKE (not REVOKE GRANT OPTION FOR) or null. `kind` is the object type
 * (bare `on x` = table); `schemas` is set for `on all <kind>s in schema ...`,
 * otherwise `names` lists the objects (a function's argument list is dropped).
 * `grantees` are normalised; `public` is the PUBLIC pseudo-role.
 */
export function parseRevoke(text) {
  const match = REVOKE.exec(text);
  if (!match) return null;
  const [, privileges, object, to] = match;
  const grantees = splitTopLevel(to.replace(REVOKE_TAIL, '')).map((grantee) =>
    normIdent(grantee.replace(/^group\s+/i, ''))
  );
  const all = ALL_IN_SCHEMA.exec(object.trim());
  if (all) {
    const kind = all[1].toLowerCase().replace(/s$/, '');
    const schemas = splitTopLevel(all[2]).map(normIdent);
    return { privileges, kind, schemas, names: [], grantees };
  }
  const typed = OBJECT_KIND.exec(object.trim());
  const kind = typed ? typed[1].toLowerCase() : 'table';
  const names = splitTopLevel(typed ? typed[2] : object)
    .map(parseName)
    .filter(Boolean);
  return { privileges, kind, schemas: null, names, grantees };
}

/**
 * Opt-outs written as `--` comments: `<tag>: skip <reason>` skips the file,
 * `<tag>: skip-<kind> <name> <reason>` one object (a bare name matches any
 * schema). Without a reason neither counts.
 */
export function readOptOuts(comments, tag, kind) {
  const file = new RegExp(`^\\s*${tag}:\\s*skip\\s+\\S`, 'i');
  const one = new RegExp(`^\\s*${tag}:\\s*skip-${kind}\\s+(${QNAME})\\s+\\S`, 'i');
  const skipped = comments
    .map((c) => one.exec(c)?.[1])
    .filter(Boolean)
    .map(parseName);
  return {
    isFileSkipped: comments.some((c) => file.test(c)),
    isSkipped: ({ schema, name }) =>
      skipped.some((s) => s.name === name && (s.schema === null || s.schema === schema)),
  };
}
