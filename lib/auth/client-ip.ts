import 'server-only';
import { headers } from 'next/headers';

type HeaderReader = { get(name: string): string | null };

/** The caller's address as the platform forwards it, or 'unknown'. */
export function clientIpFrom(source: HeaderReader): string {
  const forwarded = source.get('x-forwarded-for');
  return forwarded?.split(',')[0].trim() || source.get('x-real-ip') || 'unknown';
}

/** {@link clientIpFrom} for code that has no `Request`: server actions and pages. */
export async function currentClientIp(): Promise<string> {
  try {
    return clientIpFrom(await headers());
  } catch {
    // Outside a request (a script, a test) there are no headers to read.
    return 'unknown';
  }
}
