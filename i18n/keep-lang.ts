import { isAppLocale } from './locales';

/**
 * The page's own `?lang=` value, as `searchParams` hands it over (a string, an array when repeated, or nothing).
 */
export type RawLang = string | string[] | undefined;

/**
 * A server-side `redirect()` target that keeps the language the visitor asked for.
 *
 * `proxy.ts` honours `?lang=` only on the request that carries it; a redirect that drops it lands on the
 * saved profile language instead (2026-12-23: `/dashboard/admin/data-quality?lang=pl` opened in English).
 * Only a supported locale is forwarded, and an existing `lang` in the target is left alone.
 */
export function keepLang(target: string, lang: RawLang): string {
  const value = Array.isArray(lang) ? lang[0] : lang;
  if (!isAppLocale(value)) return target;
  const [path, query = ''] = target.split('?');
  const params = new URLSearchParams(query);
  if (!params.has('lang')) params.set('lang', value);
  return `${path}?${params.toString()}`;
}
