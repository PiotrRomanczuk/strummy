/**
 * @jest-environment node
 */

import { ingestTranscript, type IngestTranscriptInput } from '../lesson-transcripts';
import type { Admin } from '../lesson-transcript-matching';

jest.mock('@/lib/logger', () => ({
  createLogger: () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() }),
}));

// ---------------------------------------------------------------------------
// A recording query builder: every chained call lands on one `Call`, and the
// test's resolver decides what that call returns. Lets each case assert on
// which tables were touched and with what payload, not just on the result.
// ---------------------------------------------------------------------------

type Call = {
  table: string;
  op: 'select' | 'insert' | 'update';
  filters: Record<string, unknown>;
  payload?: Record<string, unknown>;
};
type Resolver = (call: Call) => { data: unknown; error: { message: string } | null };

function createMockAdmin(resolve: Resolver): { admin: Admin; calls: Call[] } {
  const calls: Call[] = [];
  const from = jest.fn((table: string) => {
    const call: Call = { table, op: 'select', filters: {} };
    calls.push(call);
    const chain: Record<string, unknown> = {};
    const filter = (key: string) =>
      jest.fn((...args: unknown[]) => {
        call.filters[args.length > 1 ? String(args[0]) : key] = args.length > 1 ? args[1] : args[0];
        return chain;
      });
    Object.assign(chain, {
      select: jest.fn(() => chain),
      insert: jest.fn((payload: Record<string, unknown>) => {
        Object.assign(call, { op: 'insert', payload });
        return chain;
      }),
      update: jest.fn((payload: Record<string, unknown>) => {
        Object.assign(call, { op: 'update', payload });
        return chain;
      }),
      eq: filter('eq'),
      is: filter('is'),
      neq: filter('neq'),
      gte: filter('gte'),
      lte: filter('lte'),
      or: filter('or'),
      ilike: filter('ilike'),
      limit: jest.fn(() => chain),
      single: jest.fn(() => Promise.resolve(resolve(call))),
      maybeSingle: jest.fn(() => Promise.resolve(resolve(call))),
      then: (onOk: (v: unknown) => unknown, onErr: (e: unknown) => unknown) =>
        Promise.resolve(resolve(call)).then(onOk, onErr),
    });
    return chain;
  });
  // RPCs are recorded as `rpc:<name>` with the args as filters.
  const rpc = jest.fn((name: string, args: Record<string, unknown>) => {
    const call: Call = { table: `rpc:${name}`, op: 'select', filters: args };
    calls.push(call);
    return Promise.resolve(resolve(call));
  });
  return { admin: { from, rpc } as unknown as Admin, calls };
}

const STUDENT = {
  id: 'student-1',
  full_name: 'Jan Kowalski',
  email: 'Jan@Example.pl',
  invite_email: null,
};

const baseInput: IngestTranscriptInput = {
  source: 'wispr',
  external_id: 'wispr-abc',
  started_at: '2026-10-13T16:00:00.000Z',
  ended_at: '2026-10-13T16:45:00.000Z',
  student_email: 'JAN@example.PL',
  transcript: 'Teacher: Let us start with Hammer to Fall. Student: sztos, trzeba to nagrać.',
  language: 'pl',
  teacherProfileId: 'teacher-1',
};

const ok = (data: unknown) => ({ data, error: null });

describe('ingestTranscript', () => {
  it('attaches to the existing lesson nearest started_at (case-insensitive email)', async () => {
    const { admin, calls } = createMockAdmin((call) => {
      if (call.table === 'profiles') return ok([STUDENT]);
      if (call.table === 'lessons')
        return ok([
          { id: 'lesson-far', scheduled_at: '2026-10-13T17:10:00.000Z' },
          { id: 'lesson-near', scheduled_at: '2026-10-13T16:05:00.000Z' },
        ]);
      if (call.table === 'lesson_transcripts' && call.op === 'insert') return ok({ id: 'tr-1' });
      return ok(null);
    });

    const result = await ingestTranscript(admin, baseInput);

    expect(result).toEqual({
      lessonId: 'lesson-near',
      transcriptId: 'tr-1',
      lessonCreated: false,
      student: { id: 'student-1', name: 'Jan Kowalski' },
    });
    expect(calls.some((c) => c.table === 'lessons' && c.op === 'insert')).toBe(false);
    const lookup = calls.find((c) => c.table === 'lessons' && c.op === 'select');
    expect(lookup?.filters.status).toBe('CANCELLED'); // neq: a cancelled lesson is never matched
    const insert = calls.find((c) => c.table === 'lesson_transcripts' && c.op === 'insert');
    expect(insert?.payload).toMatchObject({
      lesson_id: 'lesson-near',
      external_id: 'wispr-abc',
      body: baseInput.transcript,
      created_by: 'teacher-1',
    });
  });

  it('creates an unconfirmed (SCHEDULED) lesson when nothing is scheduled within ±90 min', async () => {
    const { admin, calls } = createMockAdmin((call) => {
      if (call.table === 'profiles') return ok([STUDENT]);
      if (call.table === 'lessons' && call.op === 'select') return ok([]);
      if (call.table === 'rpc:teacher_teaches_student') return ok(true);
      if (call.table === 'lessons' && call.op === 'insert') return ok({ id: 'lesson-new' });
      if (call.table === 'lesson_transcripts' && call.op === 'insert') return ok({ id: 'tr-2' });
      return ok(null);
    });

    const result = await ingestTranscript(admin, baseInput);

    expect(result).toMatchObject({
      lessonId: 'lesson-new',
      transcriptId: 'tr-2',
      lessonCreated: true,
    });
    const lessonInsert = calls.find((c) => c.table === 'lessons' && c.op === 'insert');
    expect(lessonInsert?.payload).toEqual({
      teacher_id: 'teacher-1',
      student_id: 'student-1',
      scheduled_at: baseInput.started_at,
      duration_minutes: 45,
      title: 'Lekcja 2026-10-13',
      status: 'SCHEDULED',
    });
  });

  it('re-ingesting the same external_id updates the text and returns the same ids', async () => {
    const { admin, calls } = createMockAdmin((call) => {
      if (call.table === 'profiles') return ok([STUDENT]);
      if (call.table === 'lesson_transcripts' && call.filters.external_id === 'wispr-abc')
        return ok({ id: 'tr-1', lesson_id: 'lesson-near' });
      if (call.table === 'lessons' && call.filters.id === 'lesson-near')
        return ok({ teacher_id: 'teacher-1' });
      return ok(null);
    });

    const result = await ingestTranscript(admin, { ...baseInput, summary: 'Second pass' });

    expect(result).toMatchObject({
      lessonId: 'lesson-near',
      transcriptId: 'tr-1',
      lessonCreated: false,
    });
    // Only the owner check reads lessons; nothing is matched or created again.
    expect(calls.filter((c) => c.table === 'lessons').map((c) => c.filters)).toEqual([
      { id: 'lesson-near' },
    ]);
    const update = calls.find((c) => c.table === 'lesson_transcripts' && c.op === 'update');
    expect(update?.filters).toEqual({ id: 'tr-1' });
    expect(update?.payload).toMatchObject({ summary: 'Second pass', body: baseInput.transcript });
  });

  it('returns student_not_found without touching lessons when no profile matches', async () => {
    const { admin, calls } = createMockAdmin((call) => {
      // ilike would also match `j_n@example.pl` — the exact check must reject it.
      if (call.table === 'profiles') return ok([{ ...STUDENT, email: 'j_n@example.pl' }]);
      return ok(null);
    });

    const result = await ingestTranscript(admin, { ...baseInput, student_email: 'jan@example.pl' });

    expect(result).toEqual({ error: 'student_not_found' });
    // One lookup per address column, and nothing else touched.
    expect([...new Set(calls.map((c) => c.table))]).toEqual(['profiles']);
  });
});

describe('ingestTranscript — two teachers', () => {
  // teacher-1 sends; student-1 has a lesson with teacher-2 in the window.
  const otherTeachersLessonInWindow = (call: Call) =>
    call.table === 'lessons' && call.op === 'select' && call.filters.teacher_id === undefined;

  it("does not attach to another teacher's lesson and refuses a lesson for their student", async () => {
    const { admin, calls } = createMockAdmin((call) => {
      if (call.table === 'profiles') return ok([STUDENT]);
      if (otherTeachersLessonInWindow(call))
        return ok([{ id: 'lesson-b', scheduled_at: '2026-10-13T16:05:00.000Z' }]);
      if (call.table === 'lessons') return ok([]); // filtered to teacher-1: nothing
      if (call.table === 'rpc:teacher_teaches_student') return ok(false);
      if (call.table === 'teacher_students') return ok([{ teacher_id: 'teacher-2' }]);
      return ok(null);
    });

    const result = await ingestTranscript(admin, baseInput);

    expect(result).toEqual({ error: 'not_your_student' });
    const lookup = calls.find((c) => c.table === 'lessons' && c.op === 'select');
    expect(lookup?.filters.teacher_id).toBe('teacher-1');
    expect(calls.some((c) => c.op === 'insert')).toBe(false);
  });

  it('creates the lesson when the student is the sender’s own', async () => {
    const { admin, calls } = createMockAdmin((call) => {
      if (call.table === 'profiles') return ok([STUDENT]);
      if (call.table === 'lessons' && call.op === 'select') return ok([]);
      if (call.table === 'rpc:teacher_teaches_student') return ok(true);
      if (call.table === 'lessons' && call.op === 'insert') return ok({ id: 'lesson-new' });
      if (call.table === 'lesson_transcripts' && call.op === 'insert') return ok({ id: 'tr-3' });
      return ok(null);
    });

    const result = await ingestTranscript(admin, baseInput);

    expect(result).toMatchObject({ lessonId: 'lesson-new', lessonCreated: true });
    const check = calls.find((c) => c.table === 'rpc:teacher_teaches_student');
    expect(check?.filters).toEqual({ _teacher_id: 'teacher-1', _student_id: 'student-1' });
  });

  it('refuses a new lesson for a student the sender has no active link with', async () => {
    const { admin, calls } = createMockAdmin((call) => {
      if (call.table === 'profiles') return ok([STUDENT]);
      if (call.table === 'lessons' && call.op === 'select') return ok([]);
      if (call.table === 'rpc:teacher_teaches_student') return ok(false);
      return ok(null);
    });

    expect(await ingestTranscript(admin, baseInput)).toEqual({ error: 'not_your_student' });
    expect(calls.some((c) => c.op === 'insert')).toBe(false);
  });

  it("refuses to overwrite another teacher's transcript by external_id", async () => {
    const { admin, calls } = createMockAdmin((call) => {
      if (call.table === 'profiles') return ok([STUDENT]);
      if (call.table === 'lesson_transcripts' && call.filters.external_id === 'wispr-abc')
        return ok({ id: 'tr-b', lesson_id: 'lesson-b' });
      if (call.table === 'lessons') return ok({ teacher_id: 'teacher-2' });
      return ok(null);
    });

    const result = await ingestTranscript(admin, baseInput);

    expect(result).toEqual({ error: 'not_your_student' });
    expect(calls.some((c) => c.op === 'update')).toBe(false);
  });

  it('an admin still matches any teacher’s lesson (no teacher filter)', async () => {
    const { admin, calls } = createMockAdmin((call) => {
      if (call.table === 'profiles') return ok([STUDENT]);
      if (call.table === 'lessons')
        return ok([{ id: 'lesson-b', scheduled_at: '2026-10-13T16:05:00.000Z' }]);
      if (call.table === 'lesson_transcripts' && call.op === 'insert') return ok({ id: 'tr-4' });
      return ok(null);
    });

    const result = await ingestTranscript(admin, { ...baseInput, isAdmin: true });

    expect(result).toMatchObject({ lessonId: 'lesson-b', lessonCreated: false });
    const lookup = calls.find((c) => c.table === 'lessons');
    expect(lookup?.filters.teacher_id).toBeUndefined();
  });
});
