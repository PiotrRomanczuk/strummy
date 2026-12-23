import type { User } from '@supabase/supabase-js';

export type FieldValue =
  { kind: 'text'; text: string } | { kind: 'date'; date: Date } | { kind: 'flag'; isOn: boolean };

export interface ServerField {
  /** Where the value sits in the server's answer, e.g. `app_metadata.provider`. */
  path: string;
  /** The last part of the path; the translation key of a known field. */
  name: string;
  value: FieldValue;
}

export type AccountState =
  'deleted' | 'banned' | 'invited' | 'unconfirmed' | 'never-signed-in' | 'active';

/** Dates that tell what happened to the account; the rest are plain fields. */
export const TIMELINE_FIELDS = [
  'last_sign_in_at',
  'recovery_sent_at',
  'email_change_sent_at',
  'reauthentication_sent_at',
  'email_confirmed_at',
  'phone_confirmed_at',
  'confirmation_sent_at',
  'invited_at',
  'created_at',
  'banned_until',
  'deleted_at',
] as const;

/** Named even when the server leaves them out, so an absence is visible. */
const OPTIONAL_FIELDS = ['phone', 'new_email', 'new_phone', 'is_sso_user'];

/** Shown by the header, the timeline or the sign-in methods. */
const SHOWN_ELSEWHERE = new Set<string>([
  ...TIMELINE_FIELDS,
  'id',
  'email',
  'identities',
  'factors',
  'app_metadata',
  'user_metadata',
]);

const ISO_DATE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

/** Null for a value that is not there. */
export function toFieldValue(value: unknown): FieldValue | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'boolean') return { kind: 'flag', isOn: value };
  if (Array.isArray(value) && value.every((item) => typeof item === 'string')) {
    return value.length > 0 ? { kind: 'text', text: value.join(', ') } : null;
  }
  if (typeof value === 'string') {
    const date = ISO_DATE.test(value) ? new Date(value) : null;
    return date && !Number.isNaN(date.getTime())
      ? { kind: 'date', date }
      : { kind: 'text', text: value };
  }
  return { kind: 'text', text: typeof value === 'object' ? JSON.stringify(value) : String(value) };
}

const entriesOf = (source: object | null | undefined, prefix: string) =>
  Object.entries(source ?? {}).map(([name, value]) => ({ path: `${prefix}${name}`, name, value }));

/**
 * Every value the header, timeline and sign-in methods do not show, including
 * fields a newer auth server adds; `empty` names the ones without a value.
 */
export function serverFields(account: User): { filled: ServerField[]; empty: string[] } {
  const topLevel = entriesOf(account, '').filter(({ name }) => !SHOWN_ELSEWHERE.has(name));
  const missing = OPTIONAL_FIELDS.filter((name) => !topLevel.some((field) => field.name === name));
  const all = [
    ...entriesOf(account.user_metadata, 'user_metadata.'),
    ...entriesOf(account.app_metadata, 'app_metadata.'),
    ...topLevel,
    ...missing.map((name) => ({ path: name, name, value: null })),
    ...(account.identities ?? []).flatMap((identity, index) =>
      entriesOf(identity.identity_data, `identities[${index}].identity_data.`)
    ),
  ].map((field) => ({ ...field, value: toFieldValue(field.value) }));

  return {
    filled: all.filter((field): field is ServerField => field.value !== null),
    empty: all.filter((field) => field.value === null).map((field) => field.name),
  };
}

/** For a label inside a sentence; the rest of it, like "(SSO)", keeps its case. */
export const lowerFirst = (label: string): string => label.charAt(0).toLowerCase() + label.slice(1);

/** `email` is the server's word for the password method; others are product names. */
export const providerName = (provider: string, emailLabel: string): string =>
  provider === 'email' ? emailLabel : provider.charAt(0).toUpperCase() + provider.slice(1);

export interface TimelineEvent {
  name: (typeof TIMELINE_FIELDS)[number];
  date: Date;
}

/** What happened to the account, newest first, and what never did. */
export function accountTimeline(account: User): { events: TimelineEvent[]; absent: string[] } {
  const record = account as unknown as Record<string, unknown>;
  const events: TimelineEvent[] = [];
  const absent: string[] = [];
  for (const name of TIMELINE_FIELDS) {
    const value = toFieldValue(record[name]);
    if (value?.kind === 'date') events.push({ name, date: value.date });
    else absent.push(name);
  }
  // Stable: events of the same second keep the order of TIMELINE_FIELDS.
  return { events: events.sort((a, b) => b.date.getTime() - a.date.getTime()), absent };
}

export function accountState(account: User, now: Date): AccountState {
  if (account.deleted_at) return 'deleted';
  if (account.banned_until && new Date(account.banned_until) > now) return 'banned';
  if (!account.email_confirmed_at && !account.phone_confirmed_at) {
    return account.invited_at ? 'invited' : 'unconfirmed';
  }
  return account.last_sign_in_at ? 'active' : 'never-signed-in';
}
