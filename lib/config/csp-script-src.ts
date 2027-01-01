const SCRIPT_SOURCES = [
  "'self'",
  // Next.js inline bootstrap.
  "'unsafe-inline'",
  // us-assets.i.posthog.com serves the analytics bundle (config.js, surveys.js).
  'https://us-assets.i.posthog.com',
  // The IFrame Player API the song card embeds its recording with (SNG-17).
  'https://www.youtube.com',
];

/**
 * CSP `script-src`. 'unsafe-eval' only outside production: React's dev build
 * uses eval() to rebuild server stack traces, and without it every page in
 * `next dev` logged an error and kept the "1 Issue" badge over the first
 * bottom-bar slot (#3747). Production never evals, so it stays out there.
 */
export function cspScriptSrc(nodeEnv: string | undefined): string {
  const sources = nodeEnv === 'production' ? SCRIPT_SOURCES : [...SCRIPT_SOURCES, "'unsafe-eval'"];
  return `script-src ${sources.join(' ')}`;
}
