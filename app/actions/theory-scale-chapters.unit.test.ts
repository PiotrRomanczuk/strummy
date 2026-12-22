import { listTheoryChaptersForScale } from './theory-scale-chapters';

const mockRoles = jest.fn();
jest.mock('@/lib/getUserWithRolesSSR', () => ({ getUserWithRolesSSR: () => mockRoles() }));
jest.mock('@/lib/logger', () => ({ createLogger: () => ({ warn: jest.fn() }) }));

// A chainable query: every builder method returns the chain; awaiting it yields `result`.
let result: { data?: unknown; error: { message: string } | null } = { error: null };
const calls: Array<[string, unknown[]]> = [];
const chain: Record<string, unknown> = {};
for (const m of ['from', 'select', 'eq', 'is', 'like', 'order', 'limit']) {
  chain[m] = (...args: unknown[]) => {
    calls.push([m, args]);
    return chain;
  };
}
chain.then = (resolve: (v: unknown) => unknown) => resolve(result);
jest.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    from: (...args: unknown[]) => (chain.from as (...a: unknown[]) => unknown)(...args),
  }),
}));

const board = (q: string) => `Tekst\n\n\`\`\`fretboard\n${q}\n\`\`\`\n`;
const course = { title: 'Skale — jak działają', is_published: true, deleted_at: null };
const row = (id: string, content: string, c: unknown = course) => ({
  id,
  title: `Rozdział ${id}`,
  content,
  course_id: 'c-1',
  course: c,
});

beforeEach(() => {
  calls.length = 0;
  result = { data: [], error: null };
  mockRoles.mockResolvedValue({ user: { id: 'u1' } });
});

describe('listTheoryChaptersForScale', () => {
  it('lists published chapters whose board opens the scale, in a published course', async () => {
    result = {
      data: [
        row('a', board('?key=C&mode=scale&scale=major')),
        row('b', board('?key=C&scale=pentatonic_major')),
        row('c', board('?key=G&scale=major'), { ...course, is_published: false }),
        row('d', board('?key=F&scale=major'), { ...course, deleted_at: '2026-12-01' }),
        row('e', board('?key=D&scale=major'), null),
      ],
      error: null,
    };
    await expect(listTheoryChaptersForScale('major')).resolves.toEqual([
      { courseId: 'c-1', lessonId: 'a', title: 'Rozdział a', courseTitle: 'Skale — jak działają' },
    ]);
    expect(calls).toEqual(
      expect.arrayContaining([
        ['from', ['theoretical_lessons']],
        ['eq', ['is_published', true]],
        ['is', ['deleted_at', null]],
        ['like', ['content', '%scale=major%']],
      ])
    );
  });

  it('caps the list at five chapters', async () => {
    result = {
      data: Array.from({ length: 8 }, (_, i) => row(`l${i}`, board('?scale=dorian'))),
      error: null,
    };
    await expect(listTheoryChaptersForScale('dorian')).resolves.toHaveLength(5);
  });

  it('asks nothing for an unknown scale or a signed-out user', async () => {
    await expect(listTheoryChaptersForScale('scale=major%')).resolves.toEqual([]);
    mockRoles.mockResolvedValue({ user: null });
    await expect(listTheoryChaptersForScale('major')).resolves.toEqual([]);
    expect(calls).toEqual([]);
  });

  it('returns nothing when the query fails', async () => {
    result = { data: null, error: { message: 'boom' } };
    await expect(listTheoryChaptersForScale('major')).resolves.toEqual([]);
  });
});
