/**
 * The database a maintenance script writes to: always taken from explicit
 * variables (no built-in address), checked by the production guard, and the
 * host is printed before anything is written.
 */
import { assertNotProductionUrl } from '../../lib/testing/rls/env';

const VARIABLES = {
  local: ['NEXT_PUBLIC_SUPABASE_LOCAL_URL', 'SUPABASE_LOCAL_SERVICE_ROLE_KEY'],
  remote: ['NEXT_PUBLIC_SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'],
} as const;

export type ScriptDbTarget = { url: string; key: string };

export function resolveScriptDb(
  who: string,
  mode: keyof typeof VARIABLES,
  env: Record<string, string | undefined> = process.env
): ScriptDbTarget {
  const [urlName, keyName] = VARIABLES[mode];
  const url = env[urlName];
  const key = env[keyName];
  if (!url || !key) {
    throw new Error(`${who}: set ${urlName} and ${keyName} (there is no default database).`);
  }
  assertNotProductionUrl(url, who);
  console.log(`${who}: database host ${new URL(url).host}\n`);
  return { url, key };
}
