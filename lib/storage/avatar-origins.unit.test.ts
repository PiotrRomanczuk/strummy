import { allowedAvatarOrigins } from './avatar-origins';

jest.mock('@/lib/logger', () => ({
  logger: { error: jest.fn(), info: jest.fn(), warn: jest.fn() },
}));

const KEYS = [
  'NEXT_PUBLIC_SUPABASE_LOCAL_URL',
  'NEXT_PUBLIC_SUPABASE_LOCAL_ANON_KEY',
  'NEXT_PUBLIC_SUPABASE_REMOTE_URL',
  'NEXT_PUBLIC_SUPABASE_REMOTE_ANON_KEY',
  'NEXT_PUBLIC_SUPABASE_URL',
  'NEXT_PUBLIC_SUPABASE_ANON_KEY',
];
const savedEnv = { ...process.env };
beforeEach(() => {
  for (const key of KEYS) delete process.env[key];
});
afterEach(() => {
  process.env = { ...savedEnv };
});

describe('allowedAvatarOrigins', () => {
  it('returns the origin of the configured project, without path or credentials', () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://proj.supabase.co/some/path';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon';
    expect(allowedAvatarOrigins()).toEqual(['https://proj.supabase.co']);
  });

  it('lists the local and the remote project when both are configured', () => {
    process.env.NEXT_PUBLIC_SUPABASE_LOCAL_URL = 'http://127.0.0.1:55321';
    process.env.NEXT_PUBLIC_SUPABASE_LOCAL_ANON_KEY = 'anon';
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://proj.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon';
    expect(allowedAvatarOrigins().sort()).toEqual([
      'http://127.0.0.1:55321',
      'https://proj.supabase.co',
    ]);
  });

  it('is empty when nothing is configured or the URL does not parse', () => {
    expect(allowedAvatarOrigins()).toEqual([]);
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'not a url';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon';
    expect(allowedAvatarOrigins()).toEqual([]);
  });
});
