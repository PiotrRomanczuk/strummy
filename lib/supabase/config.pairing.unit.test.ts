/**
 * @jest-environment node
 *
 * The service-role key comes from the same group of variables as the address:
 * LOCAL_* for the local stack, REMOTE_* or the plain names for the remote one.
 * When it is not set the admin config refuses and names the variable; the key
 * of the other database never takes its place.
 */
import { createClient } from '@supabase/supabase-js';

import { createAdminClient } from './admin';
import { getSupabaseAdminConfig } from './config';

const LOCAL_PAIR = {
  NEXT_PUBLIC_SUPABASE_LOCAL_URL: 'http://local.test',
  NEXT_PUBLIC_SUPABASE_LOCAL_ANON_KEY: 'local-anon',
};
const PLAIN_PAIR = {
  NEXT_PUBLIC_SUPABASE_URL: 'https://remote.test',
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'remote-anon',
};
const REMOTE_PAIR = {
  NEXT_PUBLIC_SUPABASE_REMOTE_URL: 'https://remote.test',
  NEXT_PUBLIC_SUPABASE_REMOTE_ANON_KEY: 'remote-anon',
};
const LOCAL_KEY = { SUPABASE_LOCAL_SERVICE_ROLE_KEY: 'local-service' };
const PLAIN_KEY = { SUPABASE_SERVICE_ROLE_KEY: 'remote-service' };
const REMOTE_KEY = { SUPABASE_REMOTE_SERVICE_ROLE_KEY: 'remote-service' };
const LOCAL = { ...LOCAL_PAIR, ...LOCAL_KEY };
const PLAIN = { ...PLAIN_PAIR, ...PLAIN_KEY };
const EVERY = { ...LOCAL, ...PLAIN, ...REMOTE_PAIR, ...REMOTE_KEY };

type Env = Record<string, string>;

function setEnv(vars: Env, nodeEnv = 'test') {
  const env: Record<string, string | undefined> = { ...process.env, NODE_ENV: nodeEnv };
  for (const name of Object.keys(EVERY)) delete env[name];
  jest.replaceProperty(process, 'env', { ...env, ...vars } as NodeJS.ProcessEnv);
}

const LOCAL_NAME = 'SUPABASE_LOCAL_SERVICE_ROLE_KEY';
const REMOTE_NAME = 'SUPABASE_SERVICE_ROLE_KEY';
const REFUSED: [why: string, env: Env, forceRemote: boolean, missing: string][] = [
  ['local pair, plain key', { ...LOCAL_PAIR, ...PLAIN_KEY }, false, LOCAL_NAME],
  ['local pair, REMOTE_* key', { ...LOCAL_PAIR, ...REMOTE_KEY }, false, LOCAL_NAME],
  ['local pair, whole remote group', { ...LOCAL_PAIR, ...PLAIN }, false, LOCAL_NAME],
  ['local pair alone', LOCAL_PAIR, false, LOCAL_NAME],
  ['empty local key', { ...EVERY, [LOCAL_NAME]: '' }, false, LOCAL_NAME],
  ['blank local key', { ...EVERY, [LOCAL_NAME]: '  ' }, false, LOCAL_NAME],
  ['plain pair, local key', { ...PLAIN_PAIR, ...LOCAL_KEY }, false, REMOTE_NAME],
  ['REMOTE_* pair, local key', { ...REMOTE_PAIR, ...LOCAL_KEY }, false, REMOTE_NAME],
  ['blank remote key', { ...PLAIN, [REMOTE_NAME]: '  ' }, false, REMOTE_NAME],
  ['remote on request, local key', { ...LOCAL, ...PLAIN_PAIR }, true, REMOTE_NAME],
];

describe.each(['development', 'test', 'production'])('with NODE_ENV=%s', (nodeEnv) => {
  it.each(REFUSED)('refuses and names what is missing: %s', (_why, env, forceRemote, missing) => {
    setEnv(env, nodeEnv);
    let message = '';
    try {
      getSupabaseAdminConfig({ forceRemote });
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message.match(/\bSUPABASE_\w+/g)).toEqual([missing]);
    expect(message).not.toMatch(/-(anon|service)\b|\.test\b/); // no value, only the name
  });
});

it('creates no client when the key is missing', () => {
  setEnv({ ...LOCAL_PAIR, ...PLAIN });
  expect(() => createAdminClient()).toThrow(LOCAL_NAME);
  expect(createClient).not.toHaveBeenCalled();
});

it('takes the plain key when the REMOTE_* one is blank: both name the remote database', () => {
  setEnv({ ...PLAIN, SUPABASE_REMOTE_SERVICE_ROLE_KEY: ' ' });
  expect(getSupabaseAdminConfig().serviceRoleKey).toBe('remote-service');
});

it('uses one side only, and refuses only when that side is incomplete, in every combination', () => {
  const names = Object.keys(EVERY) as (keyof typeof EVERY)[];
  const used = (forceRemote: boolean) => {
    try {
      const { url, serviceRoleKey } = getSupabaseAdminConfig({ forceRemote });
      return `${url} ${serviceRoleKey}`;
    } catch {
      return 'refused';
    }
  };
  for (let bits = 0; bits < 2 ** names.length; bits++) {
    const set = names.filter((_name, i) => bits & (1 << i));
    const has = (group: object) => Object.keys(group).every((name) => set.includes(name as never));
    const hasUrl =
      has({ NEXT_PUBLIC_SUPABASE_URL: 0 }) || has({ NEXT_PUBLIC_SUPABASE_REMOTE_URL: 0 });
    const hasAnon =
      has({ NEXT_PUBLIC_SUPABASE_ANON_KEY: 0 }) || has({ NEXT_PUBLIC_SUPABASE_REMOTE_ANON_KEY: 0 });
    const remote =
      hasUrl && hasAnon && (has(PLAIN_KEY) || has(REMOTE_KEY))
        ? 'https://remote.test remote-service'
        : 'refused';
    const local = has(LOCAL_KEY) ? 'http://local.test local-service' : 'refused';
    setEnv(Object.fromEntries(set.map((name) => [name, EVERY[name]])));
    expect({ set, used: used(false) }).toEqual({ set, used: has(LOCAL_PAIR) ? local : remote });
    expect({ set, onRequest: used(true) }).toEqual({ set, onRequest: remote });
  }
});
