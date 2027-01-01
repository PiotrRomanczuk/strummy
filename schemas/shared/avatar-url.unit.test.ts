import { avatarUrlSchema, isAllowedAvatarUrl, AVATAR_URL_MAX_LENGTH } from './avatar-url';

const ORIGIN = 'https://proj.supabase.co';
const OWN = `${ORIGIN}/storage/v1/object/public/avatars/u1/a.png`;
const EXTERNAL = 'https://cdn.example.com/me.png';
const origins = [ORIGIN];

describe('avatarUrlSchema, uploading on (default)', () => {
  const schema = avatarUrlSchema(origins);

  it('accepts the project storage and trims', () => {
    expect(schema.parse(`  ${OWN} `)).toBe(OWN);
  });

  it.each([null, ''])('turns %p into null', (value) => {
    expect(schema.parse(value)).toBeNull();
  });

  it.each([
    ['external https', EXTERNAL],
    ['another bucket', `${ORIGIN}/storage/v1/object/public/songs/a.png`],
    ['look-alike host', `${ORIGIN}.evil.com/storage/v1/object/public/avatars/a.png`],
    ['credentials', 'https://x:y@proj.supabase.co/storage/v1/object/public/avatars/a.png'],
    ['javascript:', 'javascript:alert(1)'],
    ['not a URL', 'text'],
    ['over-long', `${OWN}?${'a'.repeat(AVATAR_URL_MAX_LENGTH)}`],
  ])('refuses %s', (_label, value) => {
    expect(schema.safeParse(value).success).toBe(false);
  });

  it('allows plain http on an http origin of the project (local stack)', () => {
    expect(
      isAllowedAvatarUrl('http://127.0.0.1:55321/storage/v1/object/public/avatars/a.png', [
        'http://127.0.0.1:55321',
      ])
    ).toBe(true);
  });
});

describe('avatarUrlSchema, uploading off', () => {
  const schema = avatarUrlSchema(origins, false);

  it.each([EXTERNAL, OWN])('accepts the https address %s', (value) => {
    expect(schema.parse(value)).toBe(value);
  });

  it.each([null, ''])('turns %p into null', (value) => {
    expect(schema.parse(value)).toBeNull();
  });

  it.each([
    ['plain http', 'http://cdn.example.com/me.png'],
    ['javascript:', 'javascript:alert(1)'],
    ['data:', 'data:image/png;base64,AAAA'],
    ['ftp:', 'ftp://cdn.example.com/me.png'],
    ['credentials', 'https://x:y@cdn.example.com/me.png'],
    ['not a URL', 'text'],
    ['over-long', `${EXTERNAL}?${'a'.repeat(AVATAR_URL_MAX_LENGTH)}`],
  ])('refuses %s', (_label, value) => {
    expect(schema.safeParse(value).success).toBe(false);
  });
});

describe('isAllowedAvatarUrl', () => {
  it('checks the length itself when called without the schema (uploading off)', () => {
    expect(
      isAllowedAvatarUrl(`${EXTERNAL}?${'a'.repeat(AVATAR_URL_MAX_LENGTH)}`, origins, false)
    ).toBe(false);
  });
});
