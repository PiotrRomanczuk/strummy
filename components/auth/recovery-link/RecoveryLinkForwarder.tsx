'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { RESET_PASSWORD_PATH } from '@/lib/auth/recovery-session';

/** Pages that take the session out of the fragment themselves. */
const CONSUMERS = [RESET_PASSWORD_PATH, '/accept-invitation'];

const openPage = (url: string) => window.location.replace(url);

/**
 * Takes a password-reset link that landed on another page to the form.
 *
 * The auth server sends a link to its site URL when the page the mail asked for
 * is not on its redirect allow-list. The session is then in the fragment of a
 * page that does not read it, and the person would see the home page. A full
 * page load, because the form reads the fragment on its first render.
 */
export function RecoveryLinkForwarder({ open = openPage }: { open?: (url: string) => void }) {
  const pathname = usePathname();

  useEffect(() => {
    if (CONSUMERS.some((path) => pathname?.startsWith(path))) return;
    const { hash } = window.location;
    const params = new URLSearchParams(hash.slice(1));
    if (params.get('type') !== 'recovery' || !params.has('access_token')) return;
    open(`${RESET_PASSWORD_PATH}${hash}`);
  }, [pathname, open]);

  return null;
}
