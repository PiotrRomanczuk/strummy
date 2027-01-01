/**
 * AI is switched off in the app unless NEXT_PUBLIC_AI_ENABLED=true
 * (lib/config/ai.ts). Playwright reads the same variable as the app it tests,
 * so the specs of AI screens run only where those screens exist.
 */
export const IS_AI_ENABLED = process.env.NEXT_PUBLIC_AI_ENABLED === 'true';

export const AI_OFF_REASON = 'AI is switched off (NEXT_PUBLIC_AI_ENABLED is not true)';
