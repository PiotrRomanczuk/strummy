import type { IntakeAnswers } from './calcom-intake.helpers';
import {
  intakeNoteText,
  placeholderChildName,
  resolveChildProfile,
  resolveParentProfile,
} from './calcom-family';
import { findProfileByEmail } from './profile-email-lookup';

const mockWarn = jest.fn();
const mockError = jest.fn();

jest.mock('@/lib/logger', () => ({
  createLogger: () => ({
    info: jest.fn(),
    warn: (...a: unknown[]) => mockWarn(...a),
    error: (...a: unknown[]) => mockError(...a),
  }),
}));
jest.mock('@/lib/supabase/admin', () => ({ createAdminClient: jest.fn() }));
jest.mock('./profile-email-lookup', () => ({
  ...jest.requireActual('./profile-email-lookup'),
  findProfileByEmail: jest.fn(),
}));

type Admin = Parameters<typeof resolveChildProfile>[0];
type Result = { data?: unknown; error?: { message: string } | null };

/** A fake admin client that records writes and answers reads/writes from the given results. */
function makeAdmin(
  opts: { children?: unknown; readError?: string; insert?: Result; update?: Result } = {}
) {
  const inserts: Record<string, unknown>[] = [];
  const updates: Array<{ values: Record<string, unknown>; id: unknown }> = [];
  const selectChain = {
    eq: jest.fn(() => selectChain),
    then: (resolve: (value: Result) => unknown) =>
      resolve(
        opts.readError
          ? { data: null, error: { message: opts.readError } }
          : { data: 'children' in opts ? opts.children : [], error: null }
      ),
  };
  const admin = {
    from: jest.fn(() => ({
      select: jest.fn(() => selectChain),
      insert: jest.fn((values: Record<string, unknown>) => {
        inserts.push(values);
        return {
          select: () => ({
            single: async () => opts.insert ?? { data: { id: 'new-id' }, error: null },
          }),
        };
      }),
      update: jest.fn((values: Record<string, unknown>) => ({
        eq: async (_column: string, id: unknown) => {
          updates.push({ values, id });
          return opts.update ?? { error: null };
        },
      })),
    })),
  };
  return { admin: admin as unknown as Admin, inserts, updates, selectChain };
}

const intake = (overrides: Partial<IntakeAnswers> = {}): IntakeAnswers => ({
  isForChild: true,
  age: null,
  childName: null,
  skillLevel: null,
  hasOwnInstrument: null,
  ...overrides,
});

beforeEach(() => jest.clearAllMocks());

describe('intakeNoteText — edge cases', () => {
  it.each([
    [null, null],
    [0, null],
    [NaN, null],
    [1, 'Wiek ucznia (z formularza rezerwacji Cal.com): 1'],
    [120, 'Wiek ucznia (z formularza rezerwacji Cal.com): 120'],
  ])('age %p gives %p', (age, expected) => {
    expect(intakeNoteText(age)).toBe(expected);
  });
});

describe('placeholderChildName — edge cases', () => {
  it.each([
    ['Anna Kowalska', 'Dziecko Anna Kowalska'],
    ['', 'Dziecko'],
    ['   ', 'Dziecko'],
    ['Żaneta Łoś 🎸', 'Dziecko Żaneta Łoś 🎸'],
  ])('parent %j gives %j', (parent, expected) => {
    expect(placeholderChildName(parent)).toBe(expected);
  });
});

describe('resolveParentProfile — edge cases', () => {
  const find = findProfileByEmail as jest.Mock;

  it('does not touch an existing profile that is already a parent', async () => {
    find.mockResolvedValue({ id: 'p1', is_parent: true, is_student: false });
    const { admin, updates } = makeAdmin();
    await expect(resolveParentProfile(admin, 'a@example.com', 'Anna', undefined)).resolves.toBe(
      'p1'
    );
    expect(updates).toEqual([]);
  });

  it.each([
    ['a student', { id: 'p2', is_parent: false, is_student: true }],
    ['an unflagged profile', { id: 'p2', is_parent: null, is_student: null }],
  ])('flags %s who books for a child as a parent, keeping their id', async (_label, existing) => {
    find.mockResolvedValue(existing);
    const { admin, updates } = makeAdmin();
    await expect(resolveParentProfile(admin, 'a@example.com', 'Anna', undefined)).resolves.toBe(
      'p2'
    );
    expect(updates).toEqual([{ values: { is_parent: true }, id: 'p2' }]);
  });

  it('still returns the id when flagging fails, and logs no e-mail address', async () => {
    find.mockResolvedValue({ id: 'p3', is_parent: false, is_student: true });
    const { admin } = makeAdmin({ update: { error: { message: 'rls denied' } } });
    await expect(
      resolveParentProfile(admin, 'secret.parent@example.com', 'Anna', undefined)
    ).resolves.toBe('p3');
    expect(mockWarn).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(mockWarn.mock.calls)).not.toContain('secret.parent@example.com');
  });

  it('creates a shadow parent with a normalised invite address and null phone', async () => {
    find.mockResolvedValue(null);
    const { admin, inserts } = makeAdmin();
    await expect(
      resolveParentProfile(admin, '  Anna.K@Example.COM ', 'Anna Kowalska', undefined)
    ).resolves.toBe('new-id');
    expect(inserts[0]).toEqual({
      full_name: 'Anna Kowalska',
      invite_email: 'anna.k@example.com',
      phone: null,
      is_shadow: true,
      locale: 'pl',
      is_parent: true,
    });
  });

  it('keeps a given phone number as it came', async () => {
    find.mockResolvedValue(null);
    const { admin, inserts } = makeAdmin();
    await resolveParentProfile(admin, 'a@example.com', 'Anna', '+48 600 100 200');
    expect(inserts[0].phone).toBe('+48 600 100 200');
  });

  it.each([
    ['an insert error', { data: null, error: { message: 'boom' } }],
    ['no row and no error', { data: null, error: null }],
  ])('throws when creating the parent gives %s', async (_label, insert) => {
    find.mockResolvedValue(null);
    const { admin } = makeAdmin({ insert });
    await expect(resolveParentProfile(admin, 'a@example.com', 'Anna', undefined)).rejects.toThrow(
      'could not create parent profile'
    );
  });

  it('lets a failed lookup throw instead of creating a duplicate parent', async () => {
    find.mockRejectedValue(new Error('Profile lookup by email failed: down'));
    const { admin, inserts } = makeAdmin();
    await expect(resolveParentProfile(admin, 'a@example.com', 'Anna', undefined)).rejects.toThrow(
      'lookup'
    );
    expect(inserts).toEqual([]);
  });
});

describe('resolveChildProfile — named child', () => {
  const kids = (...names: Array<string | null>) =>
    names.map((full_name, i) => ({ id: `c${i + 1}`, full_name }));

  it.each([
    ['different case', 'ZUZIA'],
    ['Polish capitals', 'ŁUKASZ'],
    ['surrounding spaces', '  Zuzia  '],
  ])('finds the child by name with %s', async (_label, typed) => {
    const names = typed.includes('ŁUKASZ') ? ['Łukasz'] : ['Zuzia'];
    const { admin, inserts } = makeAdmin({ children: kids(...names) });
    await expect(
      resolveChildProfile(admin, 'p', 'Anna', intake({ childName: typed }))
    ).resolves.toBe('c1');
    expect(inserts).toEqual([]);
  });

  it('picks the right sibling of three', async () => {
    const { admin } = makeAdmin({ children: kids('Ola', 'Zuzia', 'Jaś') });
    await expect(
      resolveChildProfile(admin, 'p', 'Anna', intake({ childName: 'jaś' }))
    ).resolves.toBe('c3');
  });

  it('creates a new child for a name that matches none of several', async () => {
    const { admin, inserts } = makeAdmin({ children: kids('Ola', 'Zuzia') });
    await expect(
      resolveChildProfile(admin, 'p', 'Anna', intake({ childName: 'Jaś' }))
    ).resolves.toBe('new-id');
    expect(inserts[0]).toMatchObject({
      full_name: 'Jaś',
      parent_id: 'p',
      is_shadow: true,
      is_student: true,
    });
  });

  it('adds a sibling (does not rename) when the only child has a real, different name', async () => {
    const { admin, inserts, updates } = makeAdmin({ children: kids('Ola') });
    await resolveChildProfile(admin, 'p', 'Anna', intake({ childName: 'Jaś' }));
    expect(updates).toEqual([]);
    expect(inserts).toHaveLength(1);
  });

  it('renames a lone placeholder child instead of adding a duplicate', async () => {
    const { admin, inserts, updates } = makeAdmin({ children: kids('dziecko anna') });
    await expect(
      resolveChildProfile(admin, 'p', 'Anna', intake({ childName: 'Zuzia' }))
    ).resolves.toBe('c1');
    expect(updates).toEqual([{ values: { full_name: 'Zuzia' }, id: 'c1' }]);
    expect(inserts).toEqual([]);
  });

  it('does not rename a placeholder when there are two children', async () => {
    const { admin, updates } = makeAdmin({ children: kids('Dziecko Anna', 'Ola') });
    await resolveChildProfile(admin, 'p', 'Anna', intake({ childName: 'Zuzia' }));
    expect(updates).toEqual([]);
  });

  it('still returns the placeholder child when renaming fails, and logs an error', async () => {
    const { admin } = makeAdmin({
      children: kids('Dziecko Anna'),
      update: { error: { message: 'x' } },
    });
    await expect(
      resolveChildProfile(admin, 'p', 'Anna', intake({ childName: 'Zuzia' }))
    ).resolves.toBe('c1');
    expect(mockError).toHaveBeenCalledTimes(1);
  });
});

describe('resolveChildProfile — no child name', () => {
  const kids = (...names: Array<string | null>) =>
    names.map((full_name, i) => ({ id: `c${i + 1}`, full_name }));

  it('creates the placeholder child for a parent with no children', async () => {
    const { admin, inserts } = makeAdmin({ children: [] });
    await expect(resolveChildProfile(admin, 'p', 'Anna', intake())).resolves.toBe('new-id');
    expect(inserts[0]).toMatchObject({ full_name: 'Dziecko Anna', student_status: 'active' });
  });

  it('uses the only child as it is, even when the child has no name', async () => {
    const { admin, inserts } = makeAdmin({ children: kids(null) });
    await expect(resolveChildProfile(admin, 'p', 'Anna', intake())).resolves.toBe('c1');
    expect(inserts).toEqual([]);
  });

  it('reuses an existing placeholder among several children and creates nothing', async () => {
    const { admin, inserts } = makeAdmin({ children: kids('Ola', 'DZIECKO ANNA', 'Jaś') });
    await expect(resolveChildProfile(admin, 'p', 'Anna', intake())).resolves.toBe('c2');
    expect(inserts).toEqual([]);
    expect(mockWarn).not.toHaveBeenCalled();
  });

  it('creates one placeholder for several children and warns with the parent id only', async () => {
    const { admin, inserts } = makeAdmin({ children: kids('Ola', 'Jaś', null) });
    await expect(resolveChildProfile(admin, 'p', 'Anna', intake())).resolves.toBe('new-id');
    expect(inserts).toHaveLength(1);
    expect(mockWarn).toHaveBeenCalledWith(expect.any(String), { parentId: 'p' });
  });

  it('gives a nameless parent the bare placeholder "Dziecko"', async () => {
    const { admin, inserts } = makeAdmin({ children: [] });
    await resolveChildProfile(admin, 'p', '  ', intake());
    expect(inserts[0].full_name).toBe('Dziecko');
  });
});

describe('resolveChildProfile — new child fields and failures', () => {
  it('stores intake answers and the age note on the new child', async () => {
    const { admin, inserts } = makeAdmin({ children: [] });
    await resolveChildProfile(
      admin,
      'p',
      'Anna',
      intake({ childName: 'Zuzia', age: 9, skillLevel: 'beginner', hasOwnInstrument: true })
    );
    expect(inserts[0]).toMatchObject({
      skill_level: 'beginner',
      has_own_instrument: true,
      notes: 'Wiek ucznia (z formularza rezerwacji Cal.com): 9',
    });
  });

  it('leaves the note empty when no age was given', async () => {
    const { admin, inserts } = makeAdmin({ children: [] });
    await resolveChildProfile(admin, 'p', 'Anna', intake({ childName: 'Zuzia' }));
    expect(inserts[0].notes).toBeNull();
  });

  it.each([
    ['an insert error', { data: null, error: { message: 'boom' } }],
    ['no row and no error', { data: null, error: null }],
  ])('throws when creating the child gives %s', async (_label, insert) => {
    const { admin } = makeAdmin({ children: [], insert });
    await expect(resolveChildProfile(admin, 'p', 'Anna', intake())).rejects.toThrow(
      'could not create child profile'
    );
  });

  it('scopes the child lookup to the parent and to students', async () => {
    const { admin, selectChain } = makeAdmin({ children: [] });
    await resolveChildProfile(admin, 'parent-x', 'Anna', intake());
    expect(selectChain.eq).toHaveBeenCalledWith('parent_id', 'parent-x');
    expect(selectChain.eq).toHaveBeenCalledWith('is_student', true);
  });

  it.each([
    ['with a child name', 'Zuzia'],
    ['without one', null],
  ])('throws and creates nothing when the children cannot be read, %s', async (_l, childName) => {
    const { admin, inserts, updates } = makeAdmin({ readError: 'timeout' });
    await expect(resolveChildProfile(admin, 'p', 'Anna', intake({ childName }))).rejects.toThrow(
      'could not read children'
    );
    expect(inserts).toEqual([]);
    expect(updates).toEqual([]);
    expect(mockError).toHaveBeenCalledTimes(1);
  });

  it('treats a null child list like an empty one', async () => {
    const { admin, inserts } = makeAdmin({ children: null });
    await expect(resolveChildProfile(admin, 'p', 'Anna', intake())).resolves.toBe('new-id');
    expect(inserts).toHaveLength(1);
  });
});
