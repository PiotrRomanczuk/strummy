/** @jest-environment node */
/**
 * The bulk import's stream: which events become lessons, as the teacher sees
 * them. Google, the session and the database are replaced; the student rule
 * itself is tested in lib/services/calendar-import-student.unit.test.ts.
 */
import { POST } from './route';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { resolveImportStudent } from '@/lib/services/calendar-import-student';

jest.mock('@/lib/supabase/server', () => ({ createClient: jest.fn() }));
jest.mock('@/lib/getUserWithRolesSSR', () => ({ getUserWithRolesSSR: jest.fn() }));
jest.mock('@/lib/google', () => ({ getGoogleClient: jest.fn(async () => ({})) }));
jest.mock('@/lib/services/billing/billing-queries', () => ({
  getBillingSettings: jest.fn(async () => ({ billingStartOn: null })),
}));
jest.mock('@/lib/services/calendar-import-student', () => ({ resolveImportStudent: jest.fn() }));
jest.mock('@/lib/calendar/calendar-utils', () => ({
  ...jest.requireActual('@/lib/calendar/calendar-utils'),
  isGuitarLesson: () => true,
}));

const mockEvents = [
  {
    id: 'ev-1',
    summary: 'Gitara',
    start: { dateTime: '2031-01-10T16:00:00Z' },
    end: { dateTime: '2031-01-10T17:00:00Z' },
    attendees: [{ email: 'guest@example.com' }],
  },
];
jest.mock('googleapis', () => ({
  google: {
    calendar: () => ({ events: { list: async () => ({ data: { items: mockEvents } }) } }),
  },
}));

const mockInserts: unknown[] = [];
jest.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: () => {
      const query: Record<string, unknown> = {};
      for (const m of ['select', 'eq']) query[m] = () => query;
      query.single = async () => ({ data: null, error: { message: 'no rows' } });
      query.insert = async (row: unknown) => (mockInserts.push(row), { error: null });
      return query;
    },
  }),
}));

type StreamEvent = { type: string; [key: string]: unknown };

async function runImport(): Promise<StreamEvent[]> {
  const request = new Request('http://localhost/api/calendar/sync/stream', {
    method: 'POST',
    body: JSON.stringify({ startDate: '2031-01-01', endDate: '2031-01-20' }),
  });
  const text = await (await POST(request)).text();
  return text
    .split('\n\n')
    .filter((chunk) => chunk.startsWith('data: '))
    .map((chunk) => JSON.parse(chunk.slice(6)) as StreamEvent);
}

const signedIn = (isAdmin: boolean) =>
  (getUserWithRolesSSR as jest.Mock).mockResolvedValue({
    user: { id: 'auth-1', email: 'teacher@studio.test' },
    profileId: 'teacher-profile',
    isAdmin,
    isTeacher: true,
  });

beforeEach(() => {
  jest.clearAllMocks();
  mockInserts.length = 0;
});

describe('POST /api/calendar/sync/stream', () => {
  it('skips an event whose student the teacher does not teach, with the fixed reason', async () => {
    signedIn(false);
    (resolveImportStudent as jest.Mock).mockResolvedValue({
      ok: false,
      reason: 'not_your_student',
    });
    const events = await runImport();
    expect(mockInserts).toEqual([]);
    expect(events).toContainEqual({
      type: 'event_skipped',
      eventId: 'ev-1',
      title: 'Gitara',
      reason: 'The student is not yours — an admin assigns them to a teacher',
    });
    expect(events.at(-1)).toMatchObject({
      type: 'complete',
      results: { imported: 0, skipped: 1, errors: 0 },
    });
    expect((resolveImportStudent as jest.Mock).mock.calls[0][1]).toEqual({
      profileId: 'teacher-profile',
      email: 'teacher@studio.test',
      isAdmin: false,
    });
  });

  it("imports an allowed student's event as the caller's lesson; an admin asks as an admin", async () => {
    signedIn(true);
    (resolveImportStudent as jest.Mock).mockResolvedValue({
      ok: true,
      studentId: 'student-1',
      via: 'student',
    });
    const events = await runImport();
    expect(mockInserts).toEqual([
      expect.objectContaining({ teacher_id: 'teacher-profile', student_id: 'student-1' }),
    ]);
    expect(events.at(-1)).toMatchObject({ results: { imported: 1, skipped: 0 } });
    expect((resolveImportStudent as jest.Mock).mock.calls[0][1]).toMatchObject({ isAdmin: true });
  });
});
