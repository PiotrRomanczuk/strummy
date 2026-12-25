import { lessonGuests, resolveLessonStudent, type CalendarAttendee } from './calendar-attendee';

const mockCreateShadow = jest.fn();
jest.mock('@/lib/services/import-utils', () => ({
  createShadowStudent: (...args: unknown[]) => mockCreateShadow(...args),
}));

type Result = { data: unknown; error: { message: string } | null };
type Admin = Parameters<typeof resolveLessonStudent>[2];

/**
 * `profiles` fake: `byColumn` answers the first lookups (`in('email' | 'invite_email')`),
 * `children` answers the `parent_id` lookup. Every `in` call is recorded.
 */
function fakeAdmin(opts: {
  byColumn?: Partial<Record<'email' | 'invite_email', Result | Error>>;
  children?: Result | Error;
}) {
  const inCalls: Array<[string, unknown[]]> = [];
  const from = jest.fn(() => {
    let column = '';
    const query = {
      select: () => query,
      eq: () => query,
      is: () => query,
      in: (col: string, values: unknown[]) => {
        column = col;
        inCalls.push([col, values]);
        return query;
      },
      then: (resolve: (r: Result) => void, reject: (e: Error) => void) => {
        const answer =
          column === 'parent_id'
            ? opts.children
            : opts.byColumn?.[column as 'email' | 'invite_email'];
        if (answer instanceof Error) return reject(answer);
        return resolve(answer ?? { data: [], error: null });
      },
    };
    return query;
  });
  return { admin: { from } as unknown as Admin, inCalls };
}

const rows = (...r: Array<{ id: string; is_student?: boolean; is_parent?: boolean }>): Result => ({
  data: r.map((x) => ({ is_student: false, is_parent: false, ...x })),
  error: null,
});

const TEACHER = 'teacher@example.com';

beforeEach(() => {
  mockCreateShadow.mockReset();
  mockCreateShadow.mockResolvedValue({ success: true, profileId: 'new-student' });
});

describe('lessonGuests: edges', () => {
  it.each<[string, CalendarAttendee[] | null | undefined]>([
    ['undefined', undefined],
    ['null', null],
    ['an empty list', []],
    ['only the teacher', [{ email: TEACHER }]],
    ['the teacher with other case and spaces', [{ email: '  Teacher@Example.COM ' }]],
    ['blank and whitespace addresses', [{ email: '' }, { email: '   ' }, { email: null }]],
  ])('gives no guests for %s', (_label, attendees) => {
    expect(lessonGuests(attendees, TEACHER)).toEqual([]);
  });

  it('merges one address written by case, spaces, and keeps the first display name', () => {
    expect(
      lessonGuests(
        [
          { email: 'Ada@Example.com', displayName: 'Ada' },
          { email: ' ada@example.COM ', displayName: 'Someone else' },
        ],
        TEACHER
      )
    ).toEqual([{ email: 'ada@example.com', displayName: 'Ada' }]);
  });

  it('treats a +tag address as a different address (no tag stripping)', () => {
    expect(
      lessonGuests(
        [{ email: 'ada@example.com' }, { email: 'ada+lekcje@example.com' }],
        TEACHER
      ).map((g) => g.email)
    ).toEqual(['ada@example.com', 'ada+lekcje@example.com']);
  });

  it('keeps Polish letters and emoji in names and strips every $$$ marker', () => {
    expect(
      lessonGuests([{ email: 'z@example.com', displayName: '$$$ $$$ Żaneta Ćwik 🎸' }], TEACHER)
    ).toEqual([{ email: 'z@example.com', displayName: 'Żaneta Ćwik 🎸' }]);
  });

  it('does not change the list it is given', () => {
    const attendees: CalendarAttendee[] = Object.freeze([
      { email: ' A@Example.com ', displayName: '$$$ A' },
    ]) as CalendarAttendee[];
    expect(() => lessonGuests(attendees, TEACHER)).not.toThrow();
    expect(attendees[0].email).toBe(' A@Example.com ');
  });
});

describe('resolveLessonStudent: edges', () => {
  it('reports no_attendee for an event with only the teacher, and asks the database nothing', async () => {
    const { admin, inCalls } = fakeAdmin({});
    await expect(resolveLessonStudent([{ email: TEACHER }], TEACHER, admin)).resolves.toEqual({
      ok: false,
      reason: 'no_attendee',
    });
    expect(inCalls).toEqual([]);
    expect(mockCreateShadow).not.toHaveBeenCalled();
  });

  it('counts one profile found by both email and invite_email once', async () => {
    const same = rows({ id: 'ada', is_student: true });
    const { admin } = fakeAdmin({ byColumn: { email: same, invite_email: same } });
    await expect(
      resolveLessonStudent([{ email: 'ada@example.com' }], TEACHER, admin)
    ).resolves.toEqual({ ok: true, studentId: 'ada', via: 'student' });
  });

  it('prefers the student role when one profile is both student and parent', async () => {
    const { admin } = fakeAdmin({
      byColumn: { email: rows({ id: 'both', is_student: true, is_parent: true }) },
    });
    await expect(
      resolveLessonStudent([{ email: 'x@example.com' }], TEACHER, admin)
    ).resolves.toEqual({ ok: true, studentId: 'both', via: 'student' });
  });

  it('sends an address with PostgREST filter characters as a plain value', async () => {
    const odd = 'a,b(c).d*e%f@example.com';
    const { admin, inCalls } = fakeAdmin({});
    await resolveLessonStudent([{ email: odd }], TEACHER, admin);
    expect(inCalls.map(([, values]) => values)).toEqual([[odd], [odd]]);
    expect(mockCreateShadow).toHaveBeenCalledWith(odd, odd.split('@')[0], '', admin);
  });

  it('reports lookup_failed, and creates nobody, when the client throws', async () => {
    const { admin } = fakeAdmin({ byColumn: { email: new Error('connection reset') } });
    await expect(
      resolveLessonStudent([{ email: 'ada@example.com' }], TEACHER, admin)
    ).resolves.toEqual({ ok: false, reason: 'lookup_failed', error: 'connection reset' });
    expect(mockCreateShadow).not.toHaveBeenCalled();
  });

  it('reports lookup_failed when only the invite_email lookup errors', async () => {
    const { admin } = fakeAdmin({
      byColumn: { email: rows(), invite_email: { data: null, error: { message: 'rls' } } },
    });
    const result = await resolveLessonStudent([{ email: 'ada@example.com' }], TEACHER, admin);
    expect(result).toEqual({ ok: false, reason: 'lookup_failed', error: 'rls' });
  });

  it('reports lookup_failed when the children lookup errors, not a guess', async () => {
    const { admin } = fakeAdmin({
      byColumn: { email: rows({ id: 'mum', is_parent: true }) },
      children: { data: null, error: { message: 'timeout' } },
    });
    await expect(
      resolveLessonStudent([{ email: 'mum@example.com' }], TEACHER, admin)
    ).resolves.toMatchObject({ ok: false, reason: 'lookup_failed', error: 'timeout' });
  });

  it('answers not_a_student for a profile that is neither student nor parent', async () => {
    const { admin } = fakeAdmin({ byColumn: { email: rows({ id: 'staff' }) } });
    await expect(
      resolveLessonStudent([{ email: 'staff@example.com' }], TEACHER, admin)
    ).resolves.toEqual({ ok: false, reason: 'not_a_student' });
  });

  it.each([
    ['a display name with first and last name', 'Jan Maria Kowalski', 'Jan', 'Maria Kowalski'],
    ['no display name (local part of the address)', '', 'jan.kowalski', ''],
    ['a display name that is only a $$$ marker', '$$$', 'jan.kowalski', ''],
  ])('names a new shadow student from %s', async (_label, displayName, first, last) => {
    const { admin } = fakeAdmin({});
    await resolveLessonStudent(
      [{ email: 'jan.kowalski@example.com', displayName }],
      TEACHER,
      admin
    );
    expect(mockCreateShadow).toHaveBeenCalledWith('jan.kowalski@example.com', first, last, admin);
  });

  it('reports lookup_failed when shadow creation succeeds without a profile id', async () => {
    mockCreateShadow.mockResolvedValue({ success: true });
    const { admin } = fakeAdmin({});
    await expect(
      resolveLessonStudent([{ email: 'new@example.com' }], TEACHER, admin)
    ).resolves.toMatchObject({ ok: false, reason: 'lookup_failed' });
  });
});
