'use server';

import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { getTranslations } from 'next-intl/server';
import { z } from 'zod';

import { createClient } from '@/lib/supabase/server';
import { PhoneSchema } from '@/schemas/shared/phone';
import { ACTION_UNAUTHORIZED, authorizeAction, runAction } from '@/lib/auth/action-auth';
import { logger } from '@/lib/logger';
import { LOCALES, LOCALE_COOKIE, type AppLocale } from '@/i18n/locales';
import { AVATAR_URL_MAX_LENGTH } from '@/schemas/shared/avatar-url';
import { isAvatarChangeAllowed } from '@/lib/storage/avatar-change';
import { FirstNameSchema, FullNameSchema, LastNameSchema } from '@/schemas/shared/profile-name';
import { resolveFullName } from '@/lib/services/profile-self-name';
import { storedAvatarUrl } from '@/lib/storage/avatar-stored';

/** Messages are not here: the action maps each failed field to a translated text. */
const ProfileUpdateSchema = z.object({
  // The same name rules as the self route; with no full_name, first/last give it.
  full_name: FullNameSchema.optional(),
  first_name: FirstNameSchema.optional(),
  last_name: LastNameSchema.optional(),
  phone: PhoneSchema,
  // The address rule (own storage or any https, by the upload switch) is applied
  // in saveProfile, where the stored value is known: an unchanged one always passes.
  avatar_url: z.string().max(AVATAR_URL_MAX_LENGTH).optional(),
});

export type ProfileSettingsField = 'full_name' | 'phone' | 'avatar_url';

export type ProfileSettingsState = {
  saved?: boolean;
  error?: string;
  /** Per-field messages, so the form can mark the field that failed. */
  fieldErrors?: Partial<Record<ProfileSettingsField, string>>;
};

type SettingsT = Awaited<ReturnType<typeof getTranslations<'Settings'>>>;
type SettingsKey = Parameters<SettingsT>[0];

const FIELD_MESSAGE: Record<ProfileSettingsField, SettingsKey> = {
  full_name: 'errNameRequired',
  phone: 'errPhone',
  avatar_url: 'errAvatarUrl',
};

const isSettingsField = (key: unknown): key is ProfileSettingsField =>
  typeof key === 'string' && key in FIELD_MESSAGE;

/** First failed field wins as the general `error`; every failed field is also reported by name. */
function validationState(t: SettingsT, issues: z.ZodIssue[]): ProfileSettingsState {
  const fieldErrors: NonNullable<ProfileSettingsState['fieldErrors']> = {};
  for (const issue of issues) {
    const field = issue.path[0];
    if (isSettingsField(field) && !fieldErrors[field]) fieldErrors[field] = t(FIELD_MESSAGE[field]);
  }
  const first = Object.values(fieldErrors)[0];
  return { error: first ?? t('errInvalidInput'), fieldErrors };
}

const opt = (v: FormDataEntryValue | null): string | undefined => {
  const s = String(v ?? '').trim();
  return s === '' ? undefined : s;
};

/** A field a person may empty: `''` when the form sent it empty, undefined when it was not sent. */
const clearable = (v: FormDataEntryValue | null): string | undefined =>
  v === null ? undefined : String(v).trim();

/** Callers read `error` as text; only the refusal for a missing session is ours to word. */
const notSignedIn =
  (t: SettingsT) =>
  (error: string): ProfileSettingsState => ({
    error: error === ACTION_UNAUTHORIZED ? t('errNotSignedIn') : error,
  });

const SAVE_NAME = { name: 'updateProfileNameAction', write: true };

/**
 * Self-edit of the caller's own Profile (RLS-scoped to auth.uid()). Covers
 * full_name + first/last name + phone + avatar_url — the same field set the
 * self route PUT /api/users/profile supports. Only sent fields are written; an
 * emptied phone or picture address is stored as "none".
 */
export async function updateProfileNameAction(
  _prev: ProfileSettingsState,
  formData: FormData
): Promise<ProfileSettingsState> {
  const t = await getTranslations('Settings');
  const parsed = ProfileUpdateSchema.safeParse({
    full_name: opt(formData.get('full_name')),
    first_name: opt(formData.get('first_name')),
    last_name: opt(formData.get('last_name')),
    phone: clearable(formData.get('phone')),
    avatar_url: clearable(formData.get('avatar_url')),
  });

  if (!parsed.success) {
    return validationState(t, parsed.error.issues);
  }

  const { data } = parsed;
  if (!data.full_name && data.first_name === undefined && data.last_name === undefined) {
    return validationState(t, [{ path: ['full_name'] } as z.ZodIssue]);
  }
  return runAction(SAVE_NAME, ({ user }) => saveProfile(t, user.id, data), notSignedIn(t));
}

async function saveProfile(
  t: SettingsT,
  userId: string,
  parsedData: z.infer<typeof ProfileUpdateSchema>
): Promise<ProfileSettingsState> {
  const supabase = await createClient();
  // Removing the picture is always allowed; the address rule is for a new one.
  if (
    parsedData.avatar_url &&
    !isAvatarChangeAllowed(parsedData.avatar_url, await storedAvatarUrl(supabase, userId))
  ) {
    return validationState(t, [{ path: ['avatar_url'] } as z.ZodIssue]);
  }
  const name = await resolveFullName(supabase, userId, parsedData);
  if (name.error === 'invalid') return validationState(t, [{ path: ['full_name'] } as z.ZodIssue]);
  if (name.error) return { error: t('errSaveFailed') };
  const updates: Record<string, unknown> = {};
  if (name.fullName !== undefined) updates.full_name = name.fullName;
  if (parsedData.first_name !== undefined) updates.first_name = parsedData.first_name;
  if (parsedData.last_name !== undefined) updates.last_name = parsedData.last_name;
  if (parsedData.phone !== undefined) updates.phone = parsedData.phone || null;
  if (parsedData.avatar_url !== undefined) updates.avatar_url = parsedData.avatar_url || null;

  // `.select('id')` makes a 0-row update detectable — without it supabase-js
  // reports success even when the WHERE clause (or RLS) matched nothing, and
  // the UI shows "✓ Saved" for a write that never happened.
  // `profiles.id` is an independent PK from `auth.uid()` since the July 27
  // rebuild — `user.id` here is the auth session id, so match on `user_id`.
  const { data: updatedRows, error } = await supabase
    .from('profiles')
    .update(updates)
    .eq('user_id', userId)
    .select('id');

  if (error) {
    logger.warn('[profile-settings] update error', { error: error.message, code: error.code });
    return { error: t('errSaveFailed') };
  }
  if (!updatedRows || updatedRows.length === 0) {
    logger.warn('[profile-settings] update matched no rows', { userId });
    return { error: t('errSaveFailed') };
  }

  revalidatePath('/dashboard/settings');
  return { saved: true };
}

const LocaleSchema = z.enum(LOCALES);

/**
 * Sets the display language. Always writes the NEXT_LOCALE cookie (works for
 * logged-out visitors on the landing page); additionally persists to
 * profiles.locale when signed in, so the preference follows the user across
 * devices/browsers.
 */
export async function updateLocaleAction(locale: AppLocale): Promise<{ error?: string }> {
  const t = await getTranslations('Settings');
  const parsed = LocaleSchema.safeParse(locale);
  if (!parsed.success) {
    return { error: t('errInvalidLanguage') };
  }

  // A logged-out visitor only gets the cookie, so a refusal here is not an error.
  const auth = await authorizeAction({ name: 'updateLocaleAction', allowsVisitors: true });

  if ('caller' in auth) {
    const userId = auth.caller.user.id;
    const supabase = await createClient();
    const { data: updatedRows, error } = await supabase
      .from('profiles')
      .update({ locale: parsed.data })
      .eq('user_id', userId)
      .select('id');

    if (error || !updatedRows || updatedRows.length === 0) {
      logger.warn('[profile-settings] locale update error', {
        error: error?.message,
        userId,
      });
      return { error: t('errSaveFailed') };
    }
  }

  const store = await cookies();
  store.set(LOCALE_COOKIE, parsed.data, {
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
    sameSite: 'lax',
  });

  revalidatePath('/', 'layout');
  return {};
}
