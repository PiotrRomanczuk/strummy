'use client';

import posthog from 'posthog-js';
import { PostHogProvider as PHProvider } from 'posthog-js/react';
import { ReactNode, useEffect } from 'react';

import { dropAddressFragments } from './posthog-address.helpers';

export function PostHogProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
    const host = process.env.NEXT_PUBLIC_POSTHOG_HOST;

    // The address of /unsubscribe carries a signed token, and analytics records addresses.
    if (!key || window.location.pathname === '/unsubscribe') return;

    posthog.init(key, {
      api_host: host || '/ingest',
      capture_pageview: false, // We capture manually for App Router
      capture_pageleave: true,
      person_profiles: 'identified_only',
      // Page addresses are recorded up to their `#`, the first one of a visit included.
      disable_capture_url_hashes: true,
      before_send: dropAddressFragments,
    });
  }, []);

  return <PHProvider client={posthog}>{children}</PHProvider>;
}
