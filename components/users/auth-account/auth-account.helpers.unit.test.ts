import type { User } from '@supabase/supabase-js';
import { accountState, accountTimeline, serverFields, toFieldValue } from './auth-account.helpers';

const NOW = new Date('2026-12-22T12:00:00Z');
const account = (overrides: Partial<User> & Record<string, unknown> = {}): User => ({
  id: 'u1',
  aud: 'authenticated',
  app_metadata: {},
  user_metadata: {},
  created_at: '2026-01-01T00:00:00Z',
  email_confirmed_at: '2026-01-02T00:00:00Z',
  last_sign_in_at: '2026-12-01T00:00:00Z',
  ...overrides,
});

describe('accountState', () => {
  it.each([
    ['active', {}],
    ['never-signed-in', { last_sign_in_at: undefined }],
    ['unconfirmed', { email_confirmed_at: undefined }],
    ['invited', { email_confirmed_at: undefined, invited_at: '2026-12-20T00:00:00Z' }],
    ['banned', { banned_until: '2126-01-01T00:00:00Z' }],
    ['active', { banned_until: '2026-12-01T00:00:00Z' }],
    ['deleted', { deleted_at: '2026-12-01T00:00:00Z', banned_until: '2126-01-01T00:00:00Z' }],
  ])('is %s for %o', (state, overrides) => {
    expect(accountState(account(overrides), NOW)).toBe(state);
  });
});

describe('toFieldValue', () => {
  it.each([
    [undefined, null],
    ['', null],
    [[], null],
    [false, { kind: 'flag', isOn: false }],
    [0, { kind: 'text', text: '0' }],
    ['2026-99-99T00:00:00Z', { kind: 'text', text: '2026-99-99T00:00:00Z' }],
    [['email', 'google'], { kind: 'text', text: 'email, google' }],
    [{ a: 1 }, { kind: 'text', text: '{"a":1}' }],
    ['2026-12-22T12:00:00Z', { kind: 'date', date: NOW }],
  ])('reads %p', (value, expected) => {
    expect(toFieldValue(value)).toEqual(expected);
  });
});

describe('accountTimeline', () => {
  it('puts the newest event first and names what never happened', () => {
    const { events, absent } = accountTimeline(account());
    expect(events.map((event) => event.name)).toEqual([
      'last_sign_in_at',
      'email_confirmed_at',
      'created_at',
    ]);
    expect(absent).toEqual(expect.arrayContaining(['invited_at', 'banned_until', 'deleted_at']));
  });
});

describe('serverFields', () => {
  it('keeps metadata, provider data and a field this page does not know yet', () => {
    const { filled } = serverFields(
      account({
        passkeys_count: 2,
        app_metadata: { providers: ['email'] },
        user_metadata: { full_name: 'Dev Student' },
        identities: [
          {
            id: 'i',
            user_id: 'u1',
            identity_id: 'x',
            provider: 'email',
            identity_data: { sub: 's' },
          },
        ],
      })
    );
    expect(filled.map((field) => field.path)).toEqual([
      'user_metadata.full_name',
      'app_metadata.providers',
      'aud',
      'passkeys_count',
      'identities[0].identity_data.sub',
    ]);
  });

  it('names an empty field once, sent empty or not sent', () => {
    expect(serverFields(account({ phone: '' })).empty).toEqual([
      'phone',
      'new_email',
      'new_phone',
      'is_sso_user',
    ]);
  });
});
