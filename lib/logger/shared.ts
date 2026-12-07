/**
 * Runtime-agnostic types and helpers shared by Node + Edge logger backends.
 * No dependencies on Node-only APIs — must work on Vercel Edge runtime.
 *
 * Phase 2 of ADR 0003. See docs/app-blueprint/adr/2026-05-17-0003-…
 */

export type LogContext = Record<string, unknown>;

export interface BoundLogger {
  debug(message: string, context?: LogContext): void;
  info(message: string, context?: LogContext): void;
  warn(message: string, context?: LogContext): void;
  error(message: string, error?: unknown, context?: LogContext): void;
}

/**
 * Keys whose values are masked before serialization. Match is
 * case-insensitive and applies to all keys at any nesting depth.
 */
export const REDACT_KEYS = new Set([
  'token',
  'access_token',
  'accesstoken',
  'refresh_token',
  'refreshtoken',
  'password',
  'api_key',
  'apikey',
  'secret',
  'client_secret',
  'clientsecret',
  'authorization',
  'cookie',
  'set-cookie',
  'recipient',
  'recipients',
]);

/**
 * Address-bearing keys are matched by suffix, not listed one by one: after
 * lower-casing and dropping `_` / `-`, any key ending in `email` (`email`,
 * `user_email`, `studentEmail`, `invite-email`, …) is masked. `emailVerified`
 * and `email_confirmed_at` do not end in `email`, so they stay readable.
 * A bare `to` is deliberately NOT masked: matching is exact, so it would also
 * hit date ranges and other non-address fields.
 */
export function isRedactedKey(key: string): boolean {
  const lower = key.toLowerCase();
  return REDACT_KEYS.has(lower) || lower.replace(/[_-]/g, '').endsWith('email');
}

/** Keys pino's path-based `redact` needs spelled out (it has no suffix match). */
export const EMAIL_KEY_VARIANTS = [
  'email',
  'user_email',
  'userEmail',
  'student_email',
  'studentEmail',
  'teacher_email',
  'teacherEmail',
  'invite_email',
  'inviteEmail',
];

function redactValue(value: unknown, seen: WeakSet<object>): unknown {
  if (value === null || value === undefined) return value;
  // Errors are left to each backend's own serializer (Object.entries(Error) is empty).
  if (value instanceof Error) return value;
  if (typeof value !== 'object') return value;
  if (seen.has(value)) return '[circular]';
  seen.add(value);
  const result = Array.isArray(value)
    ? value.map((item) => redactValue(item, seen))
    : redactWith(value as Record<string, unknown>, seen);
  seen.delete(value);
  return result;
}

function redactWith(obj: Record<string, unknown>, seen: WeakSet<object>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    out[key] = isRedactedKey(key) ? '<redacted>' : redactValue(value, seen);
  }
  return out;
}

export function redactObject(obj: Record<string, unknown>): Record<string, unknown> {
  return redactWith(obj, new WeakSet([obj]));
}

export function safeStringify(ctx: LogContext): string {
  try {
    return JSON.stringify(redactObject(ctx));
  } catch {
    return '[unserializable context]';
  }
}

/**
 * Detect whether we're running on Vercel Edge runtime.
 * Edge defines a globalThis.EdgeRuntime string identifier.
 */
export function isEdgeRuntime(): boolean {
  // @ts-expect-error — EdgeRuntime is a Vercel-injected global, not in lib.dom
  return typeof EdgeRuntime !== 'undefined';
}

/**
 * Detect whether we're running in a browser/client context.
 * Used to route browser bundles to the console-backend so the
 * Pino Node API surface (multistream, etc.) is never invoked there.
 */
export function isBrowserRuntime(): boolean {
  return typeof window !== 'undefined';
}

/**
 * Edge-safe env reads. `process.env` exists on Edge but is a static snapshot.
 */
export function readEnv(key: string): string | undefined {
  return typeof process !== 'undefined' ? process.env?.[key] : undefined;
}

export function getNodeEnv(): string | undefined {
  return readEnv('NODE_ENV');
}

export function getLogLevel(): string {
  const raw = readEnv('LOG_LEVEL')?.toLowerCase();
  if (raw === 'debug' || raw === 'info' || raw === 'warn' || raw === 'error') {
    return raw;
  }
  return getNodeEnv() === 'development' ? 'debug' : 'info';
}
