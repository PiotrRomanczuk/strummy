/** @jest-environment node */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { resolveScriptDb } from './script-db-target';

const env = (url: string) => ({
  NEXT_PUBLIC_SUPABASE_LOCAL_URL: url,
  SUPABASE_LOCAL_SERVICE_ROLE_KEY: 'local-key',
});

describe('resolveScriptDb', () => {
  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
  });

  it('refuses to guess an address when none is set', () => {
    expect(() => resolveScriptDb('import', 'local', {})).toThrow(/there is no default database/);
    expect(() => resolveScriptDb('import', 'remote', {})).toThrow(/NEXT_PUBLIC_SUPABASE_URL/);
  });

  const LOCAL = {
    NEXT_PUBLIC_SUPABASE_LOCAL_URL: 'http://192.168.1.75:55321',
    SUPABASE_LOCAL_SERVICE_ROLE_KEY: 'local-key',
  };
  const REMOTE = {
    NEXT_PUBLIC_SUPABASE_URL: 'http://192.168.1.75:55321',
    SUPABASE_SERVICE_ROLE_KEY: 'remote-key',
  };
  it.each([
    ['local', 'address', 'NEXT_PUBLIC_SUPABASE_LOCAL_URL'],
    ['local', 'key', 'SUPABASE_LOCAL_SERVICE_ROLE_KEY'],
    ['remote', 'address', 'NEXT_PUBLIC_SUPABASE_URL'],
    ['remote', 'key', 'SUPABASE_SERVICE_ROLE_KEY'],
  ] as const)(
    '%s without its %s is refused, not filled in from the other pair',
    (mode, _, name) => {
      const incomplete = { ...LOCAL, ...REMOTE, [name]: undefined };
      expect(() => resolveScriptDb('import', mode, incomplete)).toThrow(
        /there is no default database/
      );
    }
  );

  it.each(['http://127.0.0.1:54321', 'http://192.168.1.75:54321', 'https://db.strummy.online'])(
    'refuses %s',
    (url) => {
      expect(() => resolveScriptDb('import', 'local', env(url))).toThrow(/refuses to run/);
    }
  );

  it('accepts the dev stack and prints its host', () => {
    const target = resolveScriptDb('import', 'local', env('http://192.168.1.75:55321'));
    expect(target).toEqual({ url: 'http://192.168.1.75:55321', key: 'local-key' });
    expect(console.log).toHaveBeenCalledWith(expect.stringContaining('192.168.1.75:55321'));
  });

  it('reads the remote pair for the remote mode', () => {
    const target = resolveScriptDb('import', 'remote', {
      NEXT_PUBLIC_SUPABASE_URL: 'http://192.168.1.75:55321',
      SUPABASE_SERVICE_ROLE_KEY: 'remote-key',
    });
    expect(target.key).toBe('remote-key');
  });
});

// The scripts run on import, so their wiring is checked on the source.
describe.each([
  'scripts/database/seeding/import-content-plan.ts',
  'scripts/drive/sync-drive-videos.ts',
  'scripts/database/inspect-db.ts',
  'scripts/database/seeding/seed-songs.ts',
])('%s', (file) => {
  const source = readFileSync(join(__dirname, '..', '..', file), 'utf8');

  it('takes its database from resolveScriptDb only', () => {
    expect(source).toMatch(/resolveScriptDb\(/);
    expect(source).not.toMatch(/LOCAL_URL\s*=|SUPABASE_SERVICE_ROLE_KEY|127\.0\.0\.1/);
  });
});
