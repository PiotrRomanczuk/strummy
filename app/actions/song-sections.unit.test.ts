import { deleteSongSection, saveSongSection } from './song-sections';

const mockRoles = jest.fn();
jest.mock('@/lib/getUserWithRolesSSR', () => ({ getUserWithRolesSSR: () => mockRoles() }));
jest.mock('next/cache', () => ({ revalidatePath: jest.fn() }));

// A chainable query: every builder method returns the chain; awaiting it yields `result`.
let result: { data?: unknown; error: { message: string } | null } = { error: null };
const calls: Array<[string, unknown[]]> = [];
const chain: Record<string, unknown> = {};
for (const m of ['from', 'insert', 'update', 'delete', 'eq', 'select']) {
  chain[m] = (...args: unknown[]) => {
    calls.push([m, args]);
    return chain;
  };
}
chain.then = (resolve: (v: unknown) => unknown) => resolve(result);
// Not the thenable chain itself: `await createClient()` would resolve it.
jest.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    from: (...args: unknown[]) => (chain.from as (...a: unknown[]) => unknown)(...args),
  }),
}));

const SONG = '11111111-1111-4111-8111-111111111111';
const SECTION = '22222222-2222-4222-8222-222222222222';
const teacher = { user: { id: 'u1' }, isAdmin: false, isTeacher: true, isDevelopment: false };
const base = { song_id: SONG, section_type: 'verse' as const, order_position: 1 };

beforeEach(() => {
  calls.length = 0;
  result = { error: null };
  mockRoles.mockResolvedValue(teacher);
});

describe('saveSongSection', () => {
  it('inserts a new section for a teacher, defaulting number and empty text', async () => {
    result = { data: [{ id: SECTION }], error: null };
    await expect(
      saveSongSection({ ...base, section_number: null, lyrics: '  ', chords: ['G', 'C'] })
    ).resolves.toEqual({ success: true });
    expect(calls).toContainEqual([
      'insert',
      [
        {
          ...base,
          section_number: 1,
          chords: ['G', 'C'],
          lyrics: null,
          tab_notation: null,
          notes: null,
        },
      ],
    ]);
  });

  it('updates an existing section only within its song', async () => {
    await saveSongSection({ ...base, id: SECTION });
    expect(calls).toContainEqual(['eq', ['id', SECTION]]);
    expect(calls).toContainEqual(['eq', ['song_id', SONG]]);
  });

  it('refuses a student', async () => {
    mockRoles.mockResolvedValue({ ...teacher, isTeacher: false });
    await expect(saveSongSection(base)).resolves.toEqual({
      error: 'Only a teacher can edit song sections',
    });
    expect(calls).toHaveLength(0);
  });

  it('refuses a demo account', async () => {
    mockRoles.mockResolvedValue({ ...teacher, isDevelopment: true });
    const res = await saveSongSection(base);
    expect(res).toHaveProperty('error');
    expect(calls).toHaveLength(0);
  });

  it('rejects a section type the database would refuse', async () => {
    const res = await saveSongSection({ ...base, section_type: 'coda' as 'verse' });
    expect(res).toHaveProperty('error');
    expect(calls).toHaveLength(0);
  });

  it('passes a database error through', async () => {
    result = { error: { message: 'boom' } };
    await expect(saveSongSection(base)).resolves.toEqual({ error: 'boom' });
  });
});

describe('deleteSongSection', () => {
  it('deletes the section of that song', async () => {
    result = { data: [{ id: SECTION }], error: null };
    await expect(deleteSongSection({ id: SECTION, song_id: SONG })).resolves.toEqual({
      success: true,
    });
    expect(calls.map(([m]) => m)).toEqual(['from', 'delete', 'eq', 'eq', 'select']);
  });

  it('says so when RLS or a wrong song left nothing to delete', async () => {
    result = { data: [], error: null };
    await expect(deleteSongSection({ id: SECTION, song_id: SONG })).resolves.toEqual({
      error: 'Section not found',
    });
  });

  it('refuses a student', async () => {
    mockRoles.mockResolvedValue({ ...teacher, isTeacher: false });
    const res = await deleteSongSection({ id: SECTION, song_id: SONG });
    expect(res).toHaveProperty('error');
    expect(calls).toHaveLength(0);
  });
});
