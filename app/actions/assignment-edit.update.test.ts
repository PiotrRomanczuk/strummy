/**
 * updateAssignmentAction: which columns an edit writes, and what it says when
 * something fails. Who may edit whose homework is in assignment-edit.rls.test.ts.
 */
import { updateAssignmentAction, type AssignmentFormValues } from './assignment-edit';
import { ASSIGNMENT_ID, asTeacher, validValues } from './assignment-edit.fixture';

const mockCaller = jest.fn();
jest.mock('@/lib/getUserWithRolesSSR', () => ({ getUserWithRolesSSR: () => mockCaller() }));

const mockUpdate = jest.fn();
/** The stored checklist, read before it is replaced. */
const mockStored = jest.fn();
jest.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    from: () => ({
      select: () => ({ eq: () => ({ is: () => ({ maybeSingle: async () => mockStored() }) }) }),
      update: (row: unknown) => ({
        eq: () => ({
          is: () => ({ select: () => ({ single: async () => mockUpdate(row) }) }),
        }),
      }),
    }),
  }),
}));

const mockRevalidatePath = jest.fn();
jest.mock('next/cache', () => ({ revalidatePath: (p: string) => mockRevalidatePath(p) }));
const mockLogError = jest.fn();
jest.mock('@/lib/logger', () => ({
  createLogger: () => ({ error: (...args: unknown[]) => mockLogError(...args), warn: jest.fn() }),
  logger: { error: jest.fn(), warn: jest.fn(), info: jest.fn() },
}));

const save = (values: Partial<AssignmentFormValues> = {}) =>
  updateAssignmentAction(ASSIGNMENT_ID, { ...validValues, ...values });
const written = () => mockUpdate.mock.calls[0][0] as Record<string, unknown>;
const step = (id: string, text: string, done: boolean) => ({ id, text, done });

describe('updateAssignmentAction', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockCaller.mockResolvedValue(asTeacher);
    mockUpdate.mockReturnValue({ data: { id: ASSIGNMENT_ID }, error: null });
    mockStored.mockReturnValue({ data: { checklist: [] }, error: null });
  });

  it('blocks demo accounts', async () => {
    mockCaller.mockResolvedValue({ ...asTeacher, isDevelopment: true });
    expect(await save()).toEqual({ error: 'demo_blocked' });
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('clears emptied fields and leaves out the ones the caller did not send', async () => {
    await save({ description: '', dueDate: undefined, songId: null });
    // The whole row: a drill, a target, a checklist or a lesson set elsewhere is not in it.
    expect(written()).toEqual({
      title: validValues.title,
      description: null,
      due_date: null,
      song_id: null,
      updated_at: expect.any(String),
    });
  });

  it.each(['623e4567-e89b-12d3-a456-426614174555', null])(
    'never moves the homework to another lesson (lessonId %p)',
    async (lessonId) => {
      await save({ lessonId });
      expect(written()).not.toHaveProperty('lesson_id');
    }
  );

  it('writes a due date as ISO, the daily target and the submission type', async () => {
    await save({ dueDate: '2026-08-01', dailyTargetMinutes: 20, submissionType: 'audio' });
    expect(written()).toMatchObject({
      due_date: '2026-08-01T00:00:00.000Z',
      daily_target_minutes: 20,
      submission_type: 'audio',
    });
  });

  it('stores the ticks the database holds, not the ones the form loaded', async () => {
    mockStored.mockReturnValue({ data: { checklist: [step('a', 'Old text', true)] }, error: null });
    await save({ checklist: [step('b', 'New step', false), step('a', 'Bar 1', false)] });
    expect(written().checklist).toEqual([step('b', 'New step', false), step('a', 'Bar 1', true)]);
  });

  it.each([
    ['is empty', []],
    ['is not a readable checklist', 'broken'],
  ])('saves the submitted list when the stored one %s', async (_what, checklist) => {
    mockStored.mockReturnValue({ data: { checklist }, error: null });
    await save({ checklist: [step('a', 'Bar 1', true)] });
    expect(written().checklist).toEqual([step('a', 'Bar 1', true)]);
  });

  it.each([
    ['fails', { data: null, error: { code: '57014', message: 'timeout' } }, 'failed'],
    ['finds no such homework', { data: null, error: null }, 'not_found'],
  ])('writes nothing when reading the stored list %s', async (_what, answer, error) => {
    mockStored.mockReturnValue(answer);
    expect(await save({ checklist: [step('a', 'Bar 1', false)] })).toEqual({ error });
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('refuses a malformed checklist', async () => {
    expect(await save({ checklist: [step('a', '', false)] })).toEqual({ error: 'invalid' });
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it.each([
    [
      'keeps the real voicings, once each',
      ['C-open', 'C-open', 'not-a-real-voicing', 'G-open'],
      { chord_ids: ['C-open', 'G-open'] },
    ],
    ['is cleared when no voicing is real', ['nope', 'also-nope'], null],
    ['is cleared by an empty list', [], null],
  ])('a chord drill %s', async (_what, chordDrillChordIds, chord_drill) => {
    await save({ chordDrillChordIds });
    expect(written().chord_drill).toEqual(chord_drill);
  });

  it('answers "not_found" when no row was updated', async () => {
    mockUpdate.mockReturnValue({ data: null, error: { code: 'PGRST116', message: 'no rows' } });
    expect(await save()).toEqual({ error: 'not_found' });
  });

  it.each([
    ['fails', { message: 'update exploded' }],
    ['returns no row', null],
  ])('answers "failed" and logs it when the update %s', async (_what, error) => {
    mockUpdate.mockReturnValue({ data: null, error });
    expect(await save()).toEqual({ error: 'failed' });
    expect(mockLogError).toHaveBeenCalled();
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });

  it('refreshes the list and the homework page', async () => {
    expect(await save()).toEqual({ assignmentId: ASSIGNMENT_ID });
    expect(mockRevalidatePath).toHaveBeenCalledWith('/dashboard/assignments');
    expect(mockRevalidatePath).toHaveBeenCalledWith(`/dashboard/assignments/${ASSIGNMENT_ID}`);
  });
});
