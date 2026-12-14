// This file configures the initialization of Sentry on the server.
// The config you add here will be used whenever the server handles a request.
// https://docs.sentry.io/platforms/javascript/guides/nextjs/

import * as Sentry from '@sentry/nextjs';
import { SENTRY_DATA_COLLECTION } from './sentry.data-collection';

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,

  // Separates preview from production in the Sentry UI.
  environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV,

  // Groups issues by deploy and lines up with uploaded source maps.
  release: process.env.VERCEL_GIT_COMMIT_SHA,

  integrations: [
    // Add the Vercel AI SDK integration to sentry.server.config.ts
    // recordInputs/recordOutputs are off: prompts and completions can carry
    // student names and lesson notes, and `dataCollection` collects no PII for the
    // same reason. Turn on locally when debugging an AI regression.
    Sentry.vercelAIIntegration({
      recordInputs: false,
      recordOutputs: false,
    }),
  ],

  // 10% of transactions — see instrumentation-client.ts for the rationale.
  tracesSampleRate: Number(process.env.SENTRY_TRACES_SAMPLE_RATE ?? 0.1),

  // Sentry Logs stay off: SDK v11 sends logs only through `Sentry.logger.*` or a
  // logging integration, and this app uses neither (warn/error go to `system_logs`,
  // ADR 0003 Phase 2.5; the full firehose is in Vercel logs).

  // No PII: SDK v11 collects everything unless told otherwise (see the module).
  dataCollection: SENTRY_DATA_COLLECTION,
});
