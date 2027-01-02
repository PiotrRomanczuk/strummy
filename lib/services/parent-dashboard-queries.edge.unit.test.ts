import {
  getParentChildOverview,
  getParentChildren,
  resolveActiveChildId,
  type ParentChild,
} from './parent-dashboard-queries';

const mockWarn = jest.fn();
const mockProfile = jest.fn();
const mockPrefs = jest.fn();
const mockRepertoire = jest.fn();
const mockPractice = jest.fn();
const mockUpcoming = jest.fn();
const mockNote = jest.fn();
const mockAssignments = jest.fn();
const mockPast = jest.fn();
const mockNames = jest.fn();

jest.mock('@/lib/logger', () => ({
  logger: { warn: (...a: unknown[]) => mockWarn(...a), error: jest.fn(), info: jest.fn() },
}));
jest.mock('./student-detail-queries', () => ({
  getStudentProfile: (...a: unknown[]) => mockProfile(...a),
  getStudentPreferences: (...a: unknown[]) => mockPrefs(...a),
  getStudentRepertoire: (...a: unknown[]) => mockRepertoire(...a),
}));
jest.mock('./parent-health-queries', () => ({
  getStudentPracticeHistory: (...a: unknown[]) => mockPractice(...a),
  getStudentUpcomingLessons: (...a: unknown[]) => mockUpcoming(...a),
  getStudentLatestNote: (...a: unknown[]) => mockNote(...a),
}));
jest.mock('./parent-child-activity-queries', () => ({
  getChildAssignments: (...a: unknown[]) => mockAssignments(...a),
  getChildPastLessons: (...a: unknown[]) => mockPast(...a),
}));
jest.mock('./parent-teacher-names-queries', () => ({
  withChildTeacherNames: (...a: unknown[]) => mockNames(...a),
}));

type Result = { data: unknown; error: { message: string } | null };
let childrenResult: Result;
let queryCalls: Array<[string, unknown[]]>;

jest.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    from: (table: string) => {
      queryCalls.push(['from', [table]]);
      const chain: Record<string, unknown> = {};
      for (const method of ['select', 'eq']) {
        chain[method] = (...args: unknown[]) => {
          queryCalls.push([method, args]);
          return chain;
        };
      }
      chain.order = async (...args: unknown[]) => {
        queryCalls.push(['order', args]);
        return childrenResult;
      };
      return chain;
    },
  }),
}));

const child = (id: string, name = `Child ${id}`): ParentChild => ({ id, name, email: null });

beforeEach(() => {
  jest.clearAllMocks();
  queryCalls = [];
  childrenResult = { data: [], error: null };
});

describe('resolveActiveChildId — the ?child= parameter', () => {
  const family = [child('a'), child('b'), child('c')];

  it.each([
    ['an empty string', ''],
    ['whitespace', ' '],
    ['an id of another family', 'foreign-child'],
    ['an id in the wrong case', 'B'],
    ['an id with a trailing space', 'b '],
    ['a filter fragment', 'b,id.neq.a'],
    ['a very long value', 'x'.repeat(10_000)],
    ['no id at all', undefined],
  ])('falls back to the first child for %s', (_label, requested) => {
    expect(resolveActiveChildId(family, requested)).toBe('a');
  });

  it('falls back to the first child when the parameter is repeated (?child=b&child=c gives an array)', () => {
    expect(resolveActiveChildId(family, ['b', 'c'] as unknown as string)).toBe('a');
  });

  it('returns null for a parent with no children, whatever is requested', () => {
    expect(resolveActiveChildId([], 'a')).toBeNull();
    expect(resolveActiveChildId([], undefined)).toBeNull();
    expect(resolveActiveChildId([], '')).toBeNull();
  });

  it('returns the only child for a parent with one child, requested or not', () => {
    expect(resolveActiveChildId([child('a')], 'a')).toBe('a');
    expect(resolveActiveChildId([child('a')], undefined)).toBe('a');
    expect(resolveActiveChildId([child('a')], 'other')).toBe('a');
  });

  it.each(['a', 'b', 'c'])('picks child %s when requested among three', (id) => {
    expect(resolveActiveChildId(family, id)).toBe(id);
  });

  it('keeps the first of two children with the same id', () => {
    expect(resolveActiveChildId([child('a', 'One'), child('a', 'Two')], 'a')).toBe('a');
  });

  it('does not change the list it was given', () => {
    const copy = [...family];
    resolveActiveChildId(family, 'c');
    expect(family).toEqual(copy);
  });
});

describe('getParentChildren — edge cases', () => {
  it('returns [] for a parent with no children', async () => {
    await expect(getParentChildren('p1')).resolves.toEqual([]);
  });

  it('returns [] and logs only the message when the query fails', async () => {
    childrenResult = { data: null, error: { message: 'jwt expired' } };
    await expect(getParentChildren('p1')).resolves.toEqual([]);
    expect(mockWarn).toHaveBeenCalledWith(expect.any(String), { error: 'jwt expired' });
  });

  it('returns [] for null data without an error', async () => {
    childrenResult = { data: null, error: null };
    await expect(getParentChildren('p1')).resolves.toEqual([]);
  });

  it('keeps all three children in the order the database gave', async () => {
    childrenResult = {
      data: [
        { id: 'c1', full_name: 'Ala', email: null },
        { id: 'c2', full_name: 'Łukasz', email: null },
        { id: 'c3', full_name: 'Zuzia', email: null },
      ],
      error: null,
    };
    const children = await getParentChildren('p1');
    expect(children.map((c) => c.name)).toEqual(['Ala', 'Łukasz', 'Zuzia']);
  });

  it('keeps a shadow child (no e-mail, no sign-in) with a name and a null address', async () => {
    childrenResult = { data: [{ id: 'c1', full_name: 'Zuzia', email: null }], error: null };
    await expect(getParentChildren('p1')).resolves.toEqual([
      { id: 'c1', name: 'Zuzia', email: null },
    ]);
  });

  it('gives id, name and address of each child: name, then e-mail, then a fixed word', async () => {
    childrenResult = {
      data: [
        { id: 'c1', full_name: 'Lily Park', email: 'lily@example.com' },
        { id: 'c2', full_name: null, email: 'sam@example.com' },
        { id: 'c3', full_name: null, email: null },
      ],
      error: null,
    };
    await expect(getParentChildren('p1')).resolves.toEqual([
      { id: 'c1', name: 'Lily Park', email: 'lily@example.com' },
      { id: 'c2', name: 'sam@example.com', email: 'sam@example.com' },
      { id: 'c3', name: 'Your child', email: null },
    ]);
  });

  it.each(['', '   '])(
    'treats a name of %p as missing: e-mail, then a fixed word',
    async (blank) => {
      childrenResult = {
        data: [
          { id: 'c1', full_name: blank, email: 'ala@example.com' },
          { id: 'c2', full_name: blank, email: blank },
        ],
        error: null,
      };
      const children = await getParentChildren('p1');
      expect(children.map((c) => c.name)).toEqual(['ala@example.com', 'Your child']);
    }
  );

  it('asks for this parent only, sorted by name', async () => {
    await getParentChildren('parent-x');
    expect(queryCalls).toContainEqual(['eq', ['parent_id', 'parent-x']]);
    expect(queryCalls).toContainEqual(['order', ['full_name', { ascending: true }]]);
  });

  it('passes a parent id full of filter characters as one plain value', async () => {
    const nasty = 'p,id.neq.x)(*%';
    await getParentChildren(nasty);
    expect(queryCalls).toContainEqual(['eq', ['parent_id', nasty]]);
  });
});

describe('getParentChildOverview — edge cases', () => {
  const now = new Date('2026-12-06T10:00:00Z');

  const arrange = (
    overrides: { profile?: unknown; prefs?: unknown; repertoire?: unknown[] } = {}
  ) => {
    mockProfile.mockResolvedValue(
      'profile' in overrides ? overrides.profile : { id: 'c1', fullName: 'Zuzia', email: null }
    );
    mockPrefs.mockResolvedValue('prefs' in overrides ? overrides.prefs : null);
    mockRepertoire.mockResolvedValue(overrides.repertoire ?? []);
    mockPractice.mockResolvedValue([]);
    mockUpcoming.mockResolvedValue([]);
    mockNote.mockResolvedValue(null);
    mockAssignments.mockResolvedValue([]);
    mockPast.mockResolvedValue([]);
    mockNames.mockImplementation(async (_id: string, lessons: unknown[], note: unknown) => ({
      lessons,
      note,
    }));
  };

  it('returns null and reads nothing else when the child is not readable (link removed, other family)', async () => {
    arrange({ profile: null });
    await expect(getParentChildOverview('foreign', now)).resolves.toBeNull();
    for (const query of [
      mockPrefs,
      mockRepertoire,
      mockPractice,
      mockUpcoming,
      mockNote,
      mockAssignments,
      mockPast,
    ]) {
      expect(query).not.toHaveBeenCalled();
    }
  });

  it('shows an empty but complete overview for a child with no lessons, homework, practice or songs', async () => {
    arrange();
    const overview = await getParentChildOverview('c1', now);
    expect(overview).toMatchObject({
      id: 'c1',
      name: 'Zuzia',
      skillLevel: null,
      teacherName: null,
      streakDays: 0,
      songCount: 0,
      upcomingLessons: [],
      latestNote: null,
      assignments: [],
      pastLessons: [],
      songs: [],
    });
  });

  it.each([
    ['a name', { id: 'c1', fullName: 'Zuzia', email: 'z@example.com' }, 'Zuzia'],
    ['only an e-mail', { id: 'c1', fullName: null, email: 'z@example.com' }, 'z@example.com'],
    ['nothing', { id: 'c1', fullName: null, email: null }, 'Your child'],
  ])('names a child with %s', async (_label, profile, expected) => {
    arrange({ profile });
    expect((await getParentChildOverview('c1', now))?.name).toBe(expected);
  });

  it.each([
    ['beginner', 'Beginner'],
    ['Intermediate', 'Intermediate'],
    ['ś', 'Ś'],
    ['', null],
  ])('shows skill level %j as %j', async (skillLevel, expected) => {
    arrange({ prefs: { skillLevel } });
    expect((await getParentChildOverview('c1', now))?.skillLevel).toBe(expected);
  });

  it('prefers the teacher of the latest note over the teacher of the next lesson', async () => {
    arrange();
    mockNames.mockResolvedValue({
      lessons: [{ id: 'l', teacherName: 'Next' }],
      note: { lessonId: 'n', teacherName: 'Noted' },
    });
    expect((await getParentChildOverview('c1', now))?.teacherName).toBe('Noted');
  });

  it('falls back to the next lesson teacher, then to null', async () => {
    arrange();
    mockNames.mockResolvedValue({ lessons: [{ id: 'l', teacherName: 'Next' }], note: null });
    expect((await getParentChildOverview('c1', now))?.teacherName).toBe('Next');
    mockNames.mockResolvedValue({ lessons: [{ id: 'l', teacherName: null }], note: null });
    expect((await getParentChildOverview('c1', now))?.teacherName).toBeNull();
  });

  it('passes the same instant to every time-based query', async () => {
    arrange();
    await getParentChildOverview('c1', now);
    expect(mockPractice).toHaveBeenCalledWith('c1', now);
    expect(mockNote).toHaveBeenCalledWith('c1', now);
    expect(mockAssignments).toHaveBeenCalledWith('c1', now);
    expect(mockPast).toHaveBeenCalledWith('c1', now);
  });

  it('maps the repertoire and counts every song', async () => {
    arrange({
      repertoire: [
        { id: 'r1', songId: 's1', songTitle: 'Hey Joe', songAuthor: null, status: 'learning' },
        { id: 'r2', songId: 's2', songTitle: 'Zażółć 🎸', songAuthor: 'Ktoś', status: 'mastered' },
      ],
    });
    const overview = await getParentChildOverview('c1', now);
    expect(overview?.songCount).toBe(2);
    expect(overview?.songs).toEqual([
      { id: 'r1', title: 'Hey Joe', author: null, status: 'learning' },
      { id: 'r2', title: 'Zażółć 🎸', author: 'Ktoś', status: 'mastered' },
    ]);
  });

  it('counts the streak from consecutive practice days ending today', async () => {
    arrange();
    const day = (date: string, minutes: number) => ({
      date,
      label: '',
      minutes,
      hasPractice: minutes > 0,
    });
    mockPractice.mockResolvedValue([
      day('2026-12-03', 0),
      day('2026-12-04', 10),
      day('2026-12-05', 10),
      day('2026-12-06', 10),
    ]);
    expect((await getParentChildOverview('c1', now))?.streakDays).toBe(3);
    mockPractice.mockResolvedValue([day('2026-12-05', 10), day('2026-12-06', 0)]);
    expect((await getParentChildOverview('c1', now))?.streakDays).toBe(0);
  });

  it('lets a failing sub-query reject instead of returning a half-filled overview', async () => {
    arrange();
    mockAssignments.mockRejectedValue(new Error('network down'));
    await expect(getParentChildOverview('c1', now)).rejects.toThrow('network down');
  });
});
