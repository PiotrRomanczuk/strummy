'use client';

import posthog from 'posthog-js';
import { PostHogProvider as PHProvider } from 'posthog-js/react';
import { ReactNode, useLayoutEffect } from 'react';

import { dropAddressFragments } from './posthog-address.helpers';

export function PostHogProvider({ children }: { children: ReactNode }) {
  // A layout effect: React runs every one of them before any `useEffect`, so the
  // library is set up before the children capture, identify or reset.
  useLayoutEffect(() => {
    const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
    const host = process.env.NEXT_PUBLIC_POSTHOG_HOST;

    // The address of /unsubscribe carries a signed token, and analytics records addresses.
    if (!key || window.location.pathname === '/unsubscribe') return;

    posthog.init(key, {
      api_host: host || '/ingest',
      capture_pageview: false, // We capture manually for App Router
      capture_pageleave: true,
      person_profiles: 'identified_only',
      // No cookies and nothing in the browser's storage: the visitor is held in memory only.
      persistence: 'memory',
      // Page addresses are recorded up to their `#`, the first one of a visit included.
      disable_capture_url_hashes: true,
      before_send: dropAddressFragments,
    });
  }, []);

  return <PHProvider client={posthog}>{children}</PHProvider>;
}
