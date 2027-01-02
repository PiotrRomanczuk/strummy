import { PracticeSessionInputSchema } from '../PracticeSessionSchema';

const songId = '550e8400-e29b-41d4-a716-446655440000';

const refusedPaths = (input: Record<string, unknown>) =>
  PracticeSessionInputSchema.safeParse(input).error?.issues.map((issue) => issue.path);

describe('PracticeSessionInputSchema', () => {
  it('keeps every field of a logged session', () => {
    const session = {
      song_id: songId,
      duration_minutes: 30,
      bpm_practiced: 80,
      notes: 'Practiced chord transitions',
    };

    expect(PracticeSessionInputSchema.parse(session)).toEqual(session);
  });

  it('needs only the duration', () => {
    const minimal = { duration_minutes: 15 };

    expect(PracticeSessionInputSchema.parse(minimal)).toStrictEqual(minimal);
  });

  it.each([
    ['duration_minutes', 1],
    ['duration_minutes', 480],
    ['bpm_practiced', 20],
    ['bpm_practiced', 300],
    ['notes', 'x'.repeat(500)],
  ])('takes %s at its limit (case %#)', (field, value) => {
    expect(refusedPaths({ duration_minutes: 15, [field]: value })).toBeUndefined();
  });

  it.each([
    ['duration_minutes', 0],
    ['duration_minutes', 481],
    ['duration_minutes', 15.5],
    ['bpm_practiced', 19],
    ['bpm_practiced', 301],
    ['bpm_practiced', 90.5],
    ['notes', 'x'.repeat(501)],
    ['song_id', 'not-a-uuid'],
  ])('refuses %s outside its limits (case %#)', (field, value) => {
    expect(refusedPaths({ duration_minutes: 15, [field]: value })).toEqual([[field]]);
  });
});
