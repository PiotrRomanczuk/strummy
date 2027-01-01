'use client';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { XCircle } from 'lucide-react';

/**
 * Pages that say themselves why a link did not work. Anywhere else the banner
 * cannot tell which kind of link it was, so its sentences cover both a password
 * reset and an invitation.
 */
const OWN_ERROR_SCREENS = ['/accept-invitation', '/reset-password', '/auth/auth-code-error'];

export function AuthHashErrorBanner() {
  const t = useTranslations('Auth');
  const pathname = usePathname();
  const hasOwnErrorScreen = OWN_ERROR_SCREENS.some((path) => pathname?.startsWith(path));
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    // Not only hidden: the hash is left untouched too, because the page reads
    // it (useAuthHashSession) and this banner would strip it first.
    if (hasOwnErrorScreen) return;
    const hash = window.location.hash;
    if (!hash.includes('error=')) return;

    const params = new URLSearchParams(hash.slice(1));
    const code = params.get('error_code') ?? params.get('error') ?? '';
    const description = params.get('error_description')?.replace(/\+/g, ' ') ?? '';

    // Our own sentence, not GoTrue's English `error_description`: the reader
    // is usually a just-invited student, and the raw text reads as a crash.
    let msg: string | null = null;
    if (code === 'otp_expired' || description.toLowerCase().includes('expired')) {
      msg = t('hashExpired');
    } else if (code === 'access_denied') {
      msg = t('hashDenied');
    } else if (code) {
      msg = t('hashProblem');
    }

    window.history.replaceState(null, '', window.location.pathname);
    if (msg) Promise.resolve().then(() => setMessage(msg));
  }, [t, hasOwnErrorScreen]);

  if (!message || hasOwnErrorScreen) return null;

  return (
    <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 max-w-md w-full px-4">
      {/* Solid underneath the tint: the banner lies over the page's header. */}
      <div className="rounded-lg bg-background shadow-md">
        <div className="flex items-start gap-3 rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
          <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>{message}</p>
        </div>
      </div>
    </div>
  );
}
