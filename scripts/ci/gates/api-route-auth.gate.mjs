// Gate: an API route handler that does not go through the route gate. Every
// app/api/**/route.ts calls `withApiAuth(` (lib/auth/withApiAuth.ts) or, for a
// cron endpoint, `verifyCronSecret(` (lib/auth/cron-auth.ts); a route public by
// design is listed in ALLOW_LIST with the reason. The baseline holds the routes
// that still authenticate by hand (or not at all); they move to the gate in
// stage 3, and the list only shrinks. One item per file.
//
// How a file is read: comments are stripped, then the gate call must appear as
// text. A route that re-exports its handlers (`export { GET } from '...'`) is
// judged by the file it re-exports from (one level). A gate called inside a
// helper that the route imports is NOT seen: call it in the route, or list it.
import { existsSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { stripComments } from './object-keys.mjs';
import { readText, trackedFiles } from './lib.mjs';

const ROUTE = /^app\/api\/(.+\/)?route\.(ts|tsx|js|jsx)$/;
const GATE_CALL = /\b(withApiAuth|verifyCronSecret)\s*\(/;
const REEXPORT = /export\s*(?:\{[^}]*\}|\*)\s*from\s*(['"])([^'"]+)\1/g;

// Public by design: path, reason. Each one authenticates the caller itself or has nothing to protect.
export const ALLOW_LIST = [
  [
    'app/api/health/live/route.ts',
    'liveness probe for the external uptime monitor; returns one bit, leaks nothing',
  ],
  [
    'app/api/notifications/unsubscribe/route.ts',
    'e-mail footer link; the HMAC-signed, expiring token is the credential',
  ],
  [
    'app/api/webhooks/calcom/route.ts',
    'Cal.com webhook; HMAC signature of the raw body checked before anything else',
  ],
  [
    'app/api/webhooks/infakt/route.ts',
    'inFakt webhook; HMAC (x-infakt-signature) of the raw body checked before any read, fails closed without a secret; the setup echo returns only the code it was sent',
  ],
  [
    'app/api/webhooks/google-calendar/route.ts',
    'Google push notification; x-goog-channel-token compared with the stored secret',
  ],
];

const allowed = new Set(ALLOW_LIST.map(([path]) => path));

/** Repo-relative file a re-export specifier points at, or null (package import, not tracked). */
function resolveTarget(from, specifier, tracked) {
  const base = specifier.startsWith('@/')
    ? specifier.slice(2)
    : specifier.startsWith('.')
      ? posix.join(dirname(from), specifier)
      : null;
  if (base === null) return null;
  const candidates = ['', '.ts', '.tsx', '/index.ts', '/route.ts'].map((ext) => base + ext);
  return candidates.find((c) => tracked.has(c)) ?? null;
}

function hasGate(repoRoot, file, tracked) {
  const text = stripComments(readText(repoRoot, file));
  if (GATE_CALL.test(text)) return true;
  for (const match of text.matchAll(REEXPORT)) {
    const target = resolveTarget(file, match[2], tracked);
    if (target && GATE_CALL.test(stripComments(readText(repoRoot, target)))) return true;
  }
  return false;
}

const gate = {
  id: 'api-route-auth',
  title: 'API routes (app/api/**/route.ts) outside the route gate',
  why: 'Wrap every handler in withApiAuth(request, …) (lib/auth/withApiAuth.ts), or call verifyCronSecret(request) for a cron endpoint, directly in route.ts. A route that is public by design goes into ALLOW_LIST in scripts/ci/gates/api-route-auth.gate.mjs with the reason.',
  collect(repoRoot) {
    const files = trackedFiles(repoRoot);
    const tracked = new Set(files);
    return files
      .filter((file) => ROUTE.test(file) && !allowed.has(file) && existsSync(join(repoRoot, file)))
      .filter((file) => !hasGate(repoRoot, file, tracked))
      .sort();
  },
};

export default gate;
