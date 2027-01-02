#!/usr/bin/env tsx
/**
 * Scaffold one .bru file per (method × route) from docs/api-inventory.json.
 *
 * Creates only the files that are missing; a request that is already there keeps
 * its text. `--overwrite` writes every file anew and loses what was edited by hand.
 * A path parameter becomes `{{missing_id}}` (an id no row has): put in the sample
 * id the request needs (environments/local.bru).
 *
 * Run `npm run audit:routes` first: the inventory in the repo can be older than the
 * routes. A route whose file is gone is skipped.
 *
 * Run: npm run audit:bruno [-- --overwrite]
 */

import fs from 'node:fs';
import path from 'node:path';

const REPO_ROOT = path.resolve(__dirname, '..', '..');
const INVENTORY = path.join(REPO_ROOT, 'docs', 'api-inventory.json');
const BRUNO_ROOT = path.join(REPO_ROOT, 'bruno', 'strummy');

const RESERVED = new Set(['_auth', 'environments']);
/** Routes made for API clients. Any other route that accepts a key is asked with the signed-in persona. */
const KEY_CLIENT_DOMAINS = new Set(['external', 'widget']);

interface RouteEntry {
  file: string;
  domain: string;
  path: string;
  methods: string[];
  auth: {
    requiresUser: boolean;
    requiresAdminClient: boolean;
    requiresCronSecret: boolean;
    requiresApiKey: boolean;
    requiresServiceRole: boolean;
    roleChecks: string[];
  };
  schemas: string[];
  orphan?: boolean;
}

function slugify(routePath: string): string {
  return (
    routePath
      .replace(/^\/api\/?/, '')
      .replace(/\//g, '-')
      .replace(/:/g, '')
      .replace(/[^a-z0-9-]/gi, '')
      .toLowerCase() || 'root'
  );
}

function pathWithSampleParams(routePath: string): string {
  return routePath.replace(/[:*][a-zA-Z0-9_]+/g, '{{missing_id}}');
}

function buildBru(route: RouteEntry, method: string, seq: number): string {
  const slug = slugify(route.path);
  const name = `${method.toLowerCase()}-${slug}`;
  const url = `{{baseUrl}}${pathWithSampleParams(route.path)}`;

  const usesCron = route.auth.requiresCronSecret;
  const usesApiKey =
    route.auth.requiresApiKey && (!route.auth.requiresUser || KEY_CLIENT_DOMAINS.has(route.domain));
  const usesServiceRole = route.auth.requiresServiceRole;

  let authBlock = '';
  if (usesCron) {
    authBlock = 'auth:bearer {\n  token: {{CRON_SECRET}}\n}\n';
  } else if (usesApiKey) {
    authBlock = 'auth:bearer {\n  token: {{API_KEY}}\n}\n';
  } else if (usesServiceRole) {
    authBlock = 'auth:bearer {\n  token: {{SUPABASE_SERVICE_ROLE_KEY}}\n}\n';
  }

  const hasBody = ['POST', 'PUT', 'PATCH'].includes(method);
  const bodyBlock = hasBody ? `body { json }\n\nbody:json {\n  {}\n}\n` : '';

  const authSummary =
    [
      route.auth.requiresUser && 'user',
      route.auth.requiresAdminClient && 'admin-client',
      route.auth.requiresCronSecret && 'cron-secret',
      route.auth.requiresApiKey && 'api-key',
      route.auth.requiresServiceRole && 'service-role',
      route.auth.roleChecks.length && `role:${route.auth.roleChecks.join('+')}`,
    ]
      .filter(Boolean)
      .join(', ') || 'none';
  const orphanTag = route.orphan ? ' [orphan]' : '';
  const schemaTag = route.schemas.length ? ` schemas=${route.schemas.join(',')}` : '';

  return `meta {
  name: ${name}
  type: http
  seq: ${seq}
}

${method.toLowerCase()} {
  url: ${url}
  ${hasBody ? 'body: json\n  ' : ''}auth: ${usesCron || usesApiKey || usesServiceRole ? 'bearer' : 'inherit'}
}

${authBlock}${bodyBlock}docs {
  Domain ${route.domain}${orphanTag}. Auth ${authSummary}.${schemaTag}
}
`;
}

function main(): void {
  const args = process.argv.slice(2);
  const unknown = args.filter((arg) => arg !== '--overwrite');
  if (unknown.length > 0) {
    console.error(`Unknown argument: ${unknown.join(' ')}. The only option is --overwrite.`);
    process.exit(2);
  }
  const overwrite = args.includes('--overwrite');

  const inv = JSON.parse(fs.readFileSync(INVENTORY, 'utf8')) as { routes: RouteEntry[] };
  let written = 0;
  let kept = 0;
  const seqByDomain = new Map<string, number>();

  for (const route of inv.routes) {
    if (RESERVED.has(route.domain)) continue;
    if (route.methods.length === 0) continue;
    if (!fs.existsSync(path.join(REPO_ROOT, route.file))) continue;
    const domainDir = path.join(BRUNO_ROOT, route.domain);
    fs.mkdirSync(domainDir, { recursive: true });

    for (const method of route.methods) {
      const seq = (seqByDomain.get(route.domain) ?? 0) + 1;
      seqByDomain.set(route.domain, seq);

      const slug = slugify(route.path);
      const file = path.join(domainDir, `${method.toLowerCase()}-${slug}.bru`);

      if (!overwrite && fs.existsSync(file)) {
        kept++;
        continue;
      }

      fs.writeFileSync(file, buildBru(route, method, seq));
      written++;
    }
  }

  console.log(`Bruno scaffold: ${written} files written, ${kept} already there and kept.`);
  console.log(`  → ${path.relative(REPO_ROOT, BRUNO_ROOT)}`);
}

main();
