import { z } from 'zod';

/** Where the app's own avatar uploads are served from (`avatars` bucket, public read). */
export const AVATAR_PUBLIC_PATH = '/storage/v1/object/public/avatars/';

export const AVATAR_URL_MAX_LENGTH = 500;

/**
 * A profile picture address. With uploading on: an http(s) URL of the app's own
 * storage, nothing else (`allowedOrigins` are full origins, `https://host`,
 * `http://host:port`). With uploading off the pasted link is the only way to
 * set a picture, so any `https://` address is allowed. The result is the
 * trimmed URL, or `null` for "no picture" (`null` or `''`).
 */
export function avatarUrlSchema(allowedOrigins: readonly string[], uploadEnabled = true) {
  return z
    .string()
    .trim()
    .max(AVATAR_URL_MAX_LENGTH, 'Avatar URL is too long')
    .nullable()
    .transform((value) => (value === '' ? null : value))
    .refine((value) => value === null || isAllowedAvatarUrl(value, allowedOrigins, uploadEnabled), {
      message: 'Avatar must be an image uploaded to Strummy',
    });
}

export function isAllowedAvatarUrl(
  value: string,
  allowedOrigins: readonly string[],
  uploadEnabled = true
): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.username || url.password) return false;
  if (!uploadEnabled) return url.protocol === 'https:' && value.length <= AVATAR_URL_MAX_LENGTH;
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return false;
  return allowedOrigins.includes(url.origin) && url.pathname.startsWith(AVATAR_PUBLIC_PATH);
}
