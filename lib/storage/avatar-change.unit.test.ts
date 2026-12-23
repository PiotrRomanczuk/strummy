import { isAvatarChangeAllowed } from './avatar-change';

const STORAGE = 'https://proj.supabase.co';
const OWN = `${STORAGE}/storage/v1/object/public/avatars/u1/a.png`;
const EXTERNAL = 'https://cdn.example.com/me.png';
const NAME = 'NEXT_PUBLIC_AVATAR_UPLOAD_ENABLED';

const savedEnv = { ...process.env };
beforeEach(() => {
  delete process.env.NEXT_PUBLIC_SUPABASE_LOCAL_URL;
  delete process.env.NEXT_PUBLIC_SUPABASE_LOCAL_ANON_KEY;
  process.env.NEXT_PUBLIC_SUPABASE_URL = STORAGE;
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon';
});
afterEach(() => {
  process.env = { ...savedEnv };
});

describe('isAvatarChangeAllowed, uploading on', () => {
  it('allows the project storage, refuses an external address', () => {
    expect(isAvatarChangeAllowed(OWN, null)).toBe(true);
    expect(isAvatarChangeAllowed(EXTERNAL, null)).toBe(false);
  });

  it('lets an unchanged stored external address pass', () => {
    expect(isAvatarChangeAllowed(EXTERNAL, EXTERNAL)).toBe(true);
  });

  it('refuses changing to a different external address', () => {
    expect(isAvatarChangeAllowed('https://cdn.example.com/other.png', EXTERNAL)).toBe(false);
  });
});

describe('isAvatarChangeAllowed, uploading off', () => {
  beforeEach(() => {
    process.env[NAME] = 'false';
  });

  it('allows any https address, refuses http and other schemes', () => {
    expect(isAvatarChangeAllowed(EXTERNAL, null)).toBe(true);
    expect(isAvatarChangeAllowed('http://cdn.example.com/me.png', null)).toBe(false);
    expect(isAvatarChangeAllowed('javascript:alert(1)', null)).toBe(false);
  });

  it('lets an unchanged stored value pass', () => {
    expect(
      isAvatarChangeAllowed('http://cdn.example.com/old.png', 'http://cdn.example.com/old.png')
    ).toBe(true);
  });
});
