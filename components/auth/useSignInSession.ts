'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { SESSION_CHECK_TIMEOUT_MS } from '@/components/auth/sign-in.helpers';

/**
 * True while we find out whether someone is already signed in (they go straight
 * to `nextPath`). `getUser()` can hang — supabase-js navigator.locks contention
 * under dev HMR — so it races a timeout and falls through to the form.
 *
 * `isSentBack`: the proxy refused the dashboard and sent the visitor here with a
 * reason. The session can still be alive (`profile_unavailable` does not end it)
 * and `nextPath` would only meet the same refusal, so the form shows at once,
 * with the reason.
 */
export function useSignInSession(nextPath: string, isSentBack = false): boolean {
  const router = useRouter();
  const [isChecking, setIsChecking] = useState(true);

  useEffect(() => {
    if (isSentBack) return;
    let isCancelled = false;
    const check = async () => {
      const resolveUser = createClient()
        .auth.getUser()
        .then((res) => res.data.user)
        .catch(() => null);
      const timeout = new Promise<null>((resolve) =>
        setTimeout(() => resolve(null), SESSION_CHECK_TIMEOUT_MS)
      );
      const user = await Promise.race([resolveUser, timeout]);
      if (isCancelled) return;
      if (user) router.push(nextPath);
      else setIsChecking(false);
    };
    void check();
    return () => {
      isCancelled = true;
    };
  }, [router, nextPath, isSentBack]);

  // Not the state alone: the page stays mounted while the proxy sends it back.
  return isChecking && !isSentBack;
}
