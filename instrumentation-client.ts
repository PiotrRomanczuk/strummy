// This file configures the initialization of Sentry on the client.
// The added config here will be used whenever a users loads a page in their browser.
// https://docs.sentry.io/platforms/javascript/guides/nextjs/

import * as Sentry from '@sentry/nextjs';
import { canRecordSession } from '@/lib/logger/session-replay';
import { SENTRY_DATA_COLLECTION } from './sentry.data-collection';

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,

  // Separates preview from production in the Sentry UI. Vercel injects
  // NEXT_PUBLIC_VERCEL_ENV as 'production' | 'preview' | 'development'.
  environment: process.env.NEXT_PUBLIC_VERCEL_ENV ?? process.env.NODE_ENV,

  // Groups issues by deploy and lines up with uploaded source maps.
  release: process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA,

  // No recording of a page opened with a session in its address (see the module).
  integrations: canRecordSession(window.location.hash) ? [Sentry.replayIntegration()] : [],

  // 10% of transactions. At ~20-30 DAU full tracing would burn the quota
  // for no extra signal; raise temporarily via env while debugging.
  tracesSampleRate: Number(process.env.NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE ?? 0.1),

  // Sentry Logs stay off: SDK v11 sends logs only through `Sentry.logger.*` or a
  // logging integration, and this app uses neither (warn/error go to `system_logs`,
  // ADR 0003 Phase 2.5; the full firehose is in Vercel logs).

  // Define how likely Replay events are sampled.
  // This sets the sample rate to be 10%. You may want this to be 100% while
  // in development and sample at a lower rate in production
  replaysSessionSampleRate: 0.1,

  // Define how likely Replay events are sampled when an error occurs.
  replaysOnErrorSampleRate: 1.0,

  // No PII: SDK v11 collects everything unless told otherwise (see the module).
  dataCollection: SENTRY_DATA_COLLECTION,
});

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
