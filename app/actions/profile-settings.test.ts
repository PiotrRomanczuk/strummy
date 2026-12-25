/**
 * The paths of the profile actions that never reach the database: refusals,
 * validation and the language cookie. The writes themselves are checked on the
 * real database in profile-settings.rls.test.ts — no Supabase client is faked
 * here.
 */
import { updateProfileNameAction, updateLocaleAction } from './profile-settings';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { storedAvatarUrl } from '@/lib/storage/avatar-stored';
import { __setMockLocale } from '@/lib/testing/__mocks__/next-intl-server';

jest.mock('@/lib/getUserWithRolesSSR', () => ({ getUserWithRolesSSR: jest.fn() }));
jest.mock('next/cache', () => ({ revalidatePath: jest.fn() }));
// The client is built but never queried here: the stored-address read is mocked below.
// A hand-built client; `db` sets what the one write (or name read) answers.
const db: { rows: unknown; error: unknown; stored: unknown; updates: unknown[] } = {
  rows: [{ id: 'p1' }],
  error: null,
  stored: { first_name: 'Old', last_name: 'Doe' },
  updates: [],
};
jest.mock('@supabase/ssr', () => ({
  createServerClient: jest.fn(() => ({
    from: () => {
      const query = {
        update: (values: unknown) => (db.updates.push(values), query),
        select: (columns: string) =>
          columns === 'id' ? Promise.resolve({ data: db.rows, error: db.error }) : query,
        eq: () => query,
        single: async () => ({ data: db.stored, error: null }),
      };
      return query;
    },
  })),
}));
jest.mock('@/lib/storage/avatar-stored', () => ({ storedAvatarUrl: jest.fn() }));

const mockCookieSet = jest.fn();
jest.mock('next/headers', () => ({
  cookies: jest.fn(() =>
    Promise.resolve({ set: mockCookieSet, get: () => undefined, getAll: () => [] })
  ),
}));

const mockRoles = getUserWithRolesSSR as jest.MockedFunction<typeof getUserWithRolesSSR>;
type Roles = Awaited<ReturnType<typeof getUserWithRolesSSR>>;

const signedIn = (isDevelopment = false) =>
  mockRoles.mockResolvedValue({
    user: { id: 'user-123' },
    profileId: 'profile-123',
    isAdmin: false,
    isTeacher: false,
    isStudent: true,
    isParent: false,
    isDevelopment,
  } as unknown as Roles);

const signedOut = () =>
  mockRoles.mockResolvedValue({ user: null, profileId: '' } as unknown as Roles);

const form = (fullName: string) => {
  const data = new FormData();
  data.set('full_name', fullName);
  return data;
};

beforeEach(() => {
  jest.clearAllMocks();
  Object.assign(db, {
    rows: [{ id: 'p1' }],
    error: null,
    stored: { first_name: 'Old', last_name: 'Doe' },
    updates: [],
  });
});

describe('updateProfileNameAction', () => {
  it('refuses when there is no session', async () => {
    signedOut();
    const result = await updateProfileNameAction({}, form('Ada Lovelace'));
    expect(result).toEqual({ error: 'Not signed in.' });
  });

  it('refuses a demo account', async () => {
    signedIn(true);
    const result = await updateProfileNameAction({}, form('Ada Lovelace'));
    expect(result).toEqual({ error: 'This action is not available on test accounts' });
  });

  describe('the name is stored the way the self route stores it', () => {
    const named = (fields: Record<string, string>) => {
      const data = new FormData();
      for (const [key, value] of Object.entries(fields)) data.set(key, value);
      return data;
    };

    it.each([
      ['no name at all', {}],
      ['a blank name', { full_name: '  ' }],
      ['a name over 120', { full_name: 'a'.repeat(121) }],
      [
        'a name made of two halves over 120',
        { first_name: 'a'.repeat(100), last_name: 'b'.repeat(100) },
      ],
    ])('marks the name field for %s', async (_label, fields) => {
      signedIn();
      const result = await updateProfileNameAction({}, named(fields));
      expect(result.fieldErrors).toEqual({ full_name: 'Name is required' });
    });

    it('does not mark the name field for a first name over 100', async () => {
      signedIn();
      const result = await updateProfileNameAction(
        {},
        named({ full_name: 'Ada', first_name: 'a'.repeat(101) })
      );
      expect(result.fieldErrors).toEqual({});
      expect(result.error).toBeTruthy();
    });
  });

  describe('what is written', () => {
    const save = (fields: Record<string, string>) => {
      const data = new FormData();
      for (const [key, value] of Object.entries(fields)) data.set(key, value);
      return updateProfileNameAction({}, data);
    };

    it('writes the name and phone', async () => {
      signedIn();
      const result = await save({ full_name: 'Ada', phone: '+48123456789' });
      expect(result).toEqual({ saved: true });
      expect(db.updates).toEqual([{ full_name: 'Ada', phone: '+48123456789' }]);
    });

    // The form always sends both fields. An emptied one used to count as "not
    // sent": the page said "Saved" and the old number was back after a reload.
    it('removes the phone and the picture when the form sends them empty', async () => {
      signedIn();
      expect(await save({ full_name: 'Ada', phone: ' ', avatar_url: '' })).toEqual({ saved: true });
      expect(db.updates).toEqual([{ full_name: 'Ada', phone: null, avatar_url: null }]);
      expect(storedAvatarUrl).not.toHaveBeenCalled();
    });

    it('leaves the phone and the picture alone when they are not sent', async () => {
      signedIn();
      await save({ full_name: 'Ada' });
      expect(db.updates).toEqual([{ full_name: 'Ada' }]);
    });

    it('derives the name from one half and the stored other half', async () => {
      signedIn();
      expect(await save({ first_name: 'Ada' })).toEqual({ saved: true });
      expect(db.updates).toEqual([{ full_name: 'Ada Doe', first_name: 'Ada' }]);
    });

    it('keeps an explicit full_name beside the halves', async () => {
      signedIn();
      await save({ full_name: 'Dr Ada', first_name: 'Ada', last_name: 'L' });
      expect(db.updates).toEqual([{ full_name: 'Dr Ada', first_name: 'Ada', last_name: 'L' }]);
    });

    it.each([
      ['a database error', { error: { message: 'x', code: '42' }, rows: null }],
      ['no row matched', { rows: [] }],
    ])('says the save failed on %s', async (_label, state) => {
      signedIn();
      Object.assign(db, state);
      expect(await save({ full_name: 'Ada' })).toEqual({ error: 'Could not save. Try again.' });
    });
  });

  it('rejects an empty name before looking at the session', async () => {
    signedOut();
    const result = await updateProfileNameAction({}, form('   '));
    expect(result).toEqual({
      error: 'Name is required',
      fieldErrors: { full_name: 'Name is required' },
    });
    expect(mockRoles).not.toHaveBeenCalled();
  });

  it('names every field that failed, with a translated message', async () => {
    signedOut();
    const data = form('Ada Lovelace');
    data.set('phone', 'not a phone');
    data.set('avatar_url', `https://cdn.example.com/${'a'.repeat(500)}`);
    const result = await updateProfileNameAction({}, data);
    expect(result.fieldErrors).toEqual({
      phone: 'Valid phone number required',
      avatar_url: 'Enter a valid URL',
    });
    expect(result.error).toBe('Valid phone number required');
    expect(mockRoles).not.toHaveBeenCalled();
  });

  describe('the picture address rule follows the upload switch', () => {
    const NAME = 'NEXT_PUBLIC_AVATAR_UPLOAD_ENABLED';
    const saved = process.env[NAME];
    const withAvatar = (url: string) => {
      const data = form('Ada Lovelace');
      data.set('avatar_url', url);
      return data;
    };
    const REFUSED = {
      error: 'Enter a valid URL',
      fieldErrors: { avatar_url: 'Enter a valid URL' },
    };
    beforeEach(() => {
      signedIn();
      jest.mocked(storedAvatarUrl).mockResolvedValue(null);
    });
    afterEach(() => {
      if (saved === undefined) delete process.env[NAME];
      else process.env[NAME] = saved;
    });

    it('refuses an external https address while uploading is on', async () => {
      delete process.env[NAME];
      const result = await updateProfileNameAction({}, withAvatar('https://cdn.example.com/a.png'));
      expect(result).toEqual(REFUSED);
    });

    it.each([
      ['plain http', 'http://cdn.example.com/a.png'],
      ['javascript:', 'javascript:alert(1)'],
      ['credentials', 'https://x:y@cdn.example.com/a.png'],
      ['not a URL', 'not-a-url'],
    ])('refuses %s while uploading is off', async (_label, url) => {
      process.env[NAME] = 'false';
      expect(await updateProfileNameAction({}, withAvatar(url))).toEqual(REFUSED);
    });

    it('refuses a changed address that differs from the stored one', async () => {
      delete process.env[NAME];
      jest.mocked(storedAvatarUrl).mockResolvedValue('https://cdn.example.com/old.png');
      const result = await updateProfileNameAction(
        {},
        withAvatar('https://cdn.example.com/new.png')
      );
      expect(result).toEqual(REFUSED);
    });
  });

  it('words the refusals in Polish when the language is Polish', async () => {
    __setMockLocale('pl');
    try {
      signedOut();
      expect(await updateProfileNameAction({}, form('Ada Lovelace'))).toEqual({
        error: 'Nie jesteś zalogowany.',
      });
      expect(await updateProfileNameAction({}, form(' '))).toMatchObject({
        error: 'Podaj imię i nazwisko',
      });
    } finally {
      __setMockLocale('en');
    }
  });
});

describe('updateLocaleAction', () => {
  it('sets only the cookie for a logged-out visitor', async () => {
    signedOut();
    const result = await updateLocaleAction('pl');
    expect(result).toEqual({});
    expect(mockCookieSet).toHaveBeenCalledWith('NEXT_LOCALE', 'pl', expect.any(Object));
  });

  it('persists the language of a signed-in user, and says so when nothing was saved', async () => {
    signedIn();
    expect(await updateLocaleAction('pl')).toEqual({});
    expect(db.updates).toEqual([{ locale: 'pl' }]);
    db.rows = [];
    expect(await updateLocaleAction('pl')).toEqual({ error: 'Could not save. Try again.' });
  });

  it('refuses an unknown language without touching the cookie', async () => {
    signedOut();
    const result = await updateLocaleAction('xx' as never);
    expect(result).toEqual({ error: 'Invalid language.' });
    expect(mockCookieSet).not.toHaveBeenCalled();
  });
});
