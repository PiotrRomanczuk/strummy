/**
 * Checklist toggle server action tests.
 *
 * Mirrors app/actions/__tests__/assignments.test.ts. Verifies the write-path
 * split (student → SECURITY DEFINER RPC, teacher/admin → RPC under RLS),
 * ownership/existence guards, and the pure toggle merge.
 *
 * @see app/actions/assignment-checklist.ts
 */

import { toggleChecklistItemAction } from '../assignment-checklist';
import { applyChecklistToggle } from '@/schemas/AssignmentSchema';

const mockGetUserWithRolesSSR = jest.fn();
jest.mock('@/lib/getUserWithRolesSSR', () => ({
  getUserWithRolesSSR: () => mockGetUserWithRolesSSR(),
}));

const mockSingle = jest.fn();
const mockRpc = jest.fn();
const mockUpdate = jest.fn();
// Shared by both write paths (student RPC and teacher/admin update) so a test
// can fail either one the same way.
const mockWriteResult = jest.fn();

jest.mock('@/lib/supabase/server', () => ({
  createClient: jest.fn(() =>
    Promise.resolve({
      from: () => ({
        select: () => ({ eq: () => ({ is: () => ({ single: () => mockSingle() }) }) }),
        update: (data: unknown) => {
          mockUpdate(data);
          return { eq: () => mockWriteResult() };
        },
      }),
      rpc: (name: string, args: unknown) => {
        mockRpc(name, args);
        return mockWriteResult();
      },
    })
  ),
}));

const mockRevalidatePath = jest.fn();
jest.mock('next/cache', () => ({ revalidatePath: (p: string) => mockRevalidatePath(p) }));

// Resolved lazily inside the factory — the action calls createLogger() at
// module scope, so an eagerly-captured spy would hit the TDZ.
const mockLogError = jest.fn();
jest.mock('@/lib/logger', () => ({
  createLogger: () => ({
    error: (...args: unknown[]) => mockLogError(...args),
    warn: jest.fn(),
    info: jest.fn(),
    debug: jest.fn(),
  }),
}));

const STUDENT_ID = '123e4567-e89b-12d3-a456-426614174000';
const TEACHER_ID = '223e4567-e89b-12d3-a456-426614174111';
const ASSIGNMENT_ID = '323e4567-e89b-12d3-a456-426614174001';

const CHECKLIST = [
  { id: 'a', text: 'Learn intro', done: false },
  { id: 'b', text: 'Play at 80 bpm', done: false },
];

// Auth id ≠ profile id, as for every student who claimed a shadow profile (#1079).
const asStudent = {
  user: { id: 'auth-student' },
  profileId: STUDENT_ID,
  isAdmin: false,
  isTeacher: false,
  isStudent: true,
  isDevelopment: false,
};
const asTeacher = {
  user: { id: 'auth-teacher' },
  profileId: TEACHER_ID,
  isAdmin: false,
  isTeacher: true,
  isStudent: false,
  isDevelopment: false,
};

const fetchRow = (over: Record<string, unknown> = {}) =>
  mockSingle.mockResolvedValue({
    data: {
      id: ASSIGNMENT_ID,
      teacher_id: TEACHER_ID,
      student_id: STUDENT_ID,
      checklist: CHECKLIST,
      ...over,
    },
    error: null,
  });

describe('applyChecklistToggle', () => {
  it('flips exactly one item and preserves text and order', () => {
    const out = applyChecklistToggle(CHECKLIST, 'b', true);
    expect(out).toEqual([
      { id: 'a', text: 'Learn intro', done: false },
      { id: 'b', text: 'Play at 80 bpm', done: true },
    ]);
  });
});

describe('toggleChecklistItemAction', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockWriteResult.mockResolvedValue({ error: null });
  });

  it('routes an owning student through the SECURITY DEFINER RPC (not a plain update)', async () => {
    mockGetUserWithRolesSSR.mockResolvedValue(asStudent);
    fetchRow();

    const result = await toggleChecklistItemAction(ASSIGNMENT_ID, 'a', true);

    expect(result).toEqual({ success: true });
    expect(mockRpc).toHaveBeenCalledWith('student_toggle_checklist_item', {
      p_assignment_id: ASSIGNMENT_ID,
      p_item_id: 'a',
      p_done: true,
    });
    expect(mockUpdate).not.toHaveBeenCalled();
    expect(mockRevalidatePath).toHaveBeenCalledWith(`/dashboard/assignments/${ASSIGNMENT_ID}`);
  });

  // Writing the whole list back lost a tick made at the same moment
  // (lib/testing/rls/checklist-tick-teacher.rls.test.ts shows it on the database).
  it.each([
    ['an owning teacher', asTeacher],
    ['an admin', { ...asTeacher, profileId: 'admin', isAdmin: true, isTeacher: false }],
  ])('routes %s through the one-step function, never a whole-list update', async (_who, caller) => {
    mockGetUserWithRolesSSR.mockResolvedValue(caller);
    fetchRow();

    const result = await toggleChecklistItemAction(ASSIGNMENT_ID, 'a', true);

    expect(result).toEqual({ success: true });
    expect(mockRpc).toHaveBeenCalledTimes(1);
    expect(mockRpc).toHaveBeenCalledWith('toggle_checklist_item', {
      p_assignment_id: ASSIGNMENT_ID,
      p_item_id: 'a',
      p_done: true,
    });
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('rejects a toggle of an item that does not exist', async () => {
    mockGetUserWithRolesSSR.mockResolvedValue(asStudent);
    fetchRow();

    const result = await toggleChecklistItemAction(ASSIGNMENT_ID, 'missing', true);

    expect(result).toEqual({ error: 'Checklist item not found' });
    expect(mockRpc).not.toHaveBeenCalled();
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('rejects a non-owner', async () => {
    mockGetUserWithRolesSSR.mockResolvedValue({
      user: { id: 'auth-someone-else' },
      profileId: 'someone-else',
      isAdmin: false,
      isTeacher: false,
      isStudent: true,
      isDevelopment: false,
    });
    fetchRow();

    const result = await toggleChecklistItemAction(ASSIGNMENT_ID, 'a', true);

    expect(result).toEqual({ error: 'You cannot change this assignment' });
    expect(mockRpc).not.toHaveBeenCalled();
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  // #1079: ownership is a profile-id match. A row whose student_id happens to
  // equal the caller's auth id belongs to someone else's profile.
  it('does not treat a match on the auth id as ownership', async () => {
    mockGetUserWithRolesSSR.mockResolvedValue(asStudent);
    fetchRow({ student_id: asStudent.user.id });

    const result = await toggleChecklistItemAction(ASSIGNMENT_ID, 'a', true);

    expect(result).toEqual({ error: 'You cannot change this assignment' });
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it('rejects an unauthenticated user', async () => {
    mockGetUserWithRolesSSR.mockResolvedValue({
      user: null,
      isAdmin: false,
      isTeacher: false,
      isStudent: false,
      isDevelopment: false,
    });

    const result = await toggleChecklistItemAction(ASSIGNMENT_ID, 'a', true);
    expect(result).toEqual({ error: 'Unauthorized' });
  });

  // The browser sends these values; the types end at the network.
  it.each([
    ['no value for the tick', ASSIGNMENT_ID, 'a', null],
    ['a missing tick', ASSIGNMENT_ID, 'a', undefined],
    ['a tick that is text', ASSIGNMENT_ID, 'a', 'true'],
    ['a tick that is a number', ASSIGNMENT_ID, 'a', 1],
    ['an empty step id', ASSIGNMENT_ID, '', true],
    ['a step id over 64 characters', ASSIGNMENT_ID, 'x'.repeat(65), true],
    ['an assignment id that is not a uuid', 'not-a-uuid', 'a', true],
  ])('refuses %s before reading anything', async (_what, assignmentId, itemId, done) => {
    mockGetUserWithRolesSSR.mockResolvedValue(asStudent);
    fetchRow();

    const result = await toggleChecklistItemAction(assignmentId, itemId, done as boolean);

    expect(result).toEqual({ error: 'Invalid checklist tick' });
    expect(mockSingle).not.toHaveBeenCalled();
    expect(mockRpc).not.toHaveBeenCalled();
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('rejects test-account mutations', async () => {
    mockGetUserWithRolesSSR.mockResolvedValue({ ...asStudent, isDevelopment: true });

    const result = await toggleChecklistItemAction(ASSIGNMENT_ID, 'a', true);
    expect(result).toHaveProperty('error');
    expect(mockRpc).not.toHaveBeenCalled();
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('reports not-found when the fetch itself errors', async () => {
    mockGetUserWithRolesSSR.mockResolvedValue(asStudent);
    mockSingle.mockResolvedValue({ data: null, error: { message: 'connection reset' } });

    const result = await toggleChecklistItemAction(ASSIGNMENT_ID, 'a', true);

    expect(result).toEqual({ error: 'Assignment not found' });
    expect(mockRpc).not.toHaveBeenCalled();
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('treats a malformed stored checklist as empty rather than trusting it', async () => {
    // Legacy/hand-edited rows can hold a non-conforming `checklist` value. The
    // action must fall back to [] instead of letting bad data reach the write.
    mockGetUserWithRolesSSR.mockResolvedValue(asTeacher);
    fetchRow({ checklist: 'not-a-checklist' });

    const result = await toggleChecklistItemAction(ASSIGNMENT_ID, 'a', true);

    expect(result).toEqual({ error: 'Checklist item not found' });
    expect(mockRpc).not.toHaveBeenCalled();
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('surfaces a generic error and logs details when the student RPC fails', async () => {
    mockGetUserWithRolesSSR.mockResolvedValue(asStudent);
    fetchRow();
    mockWriteResult.mockResolvedValue({ error: { message: 'rpc exploded' } });

    const result = await toggleChecklistItemAction(ASSIGNMENT_ID, 'a', true);

    expect(result).toEqual({ error: 'Failed to update checklist' });
    expect(mockLogError).toHaveBeenCalledWith('Failed to toggle checklist item', {
      assignmentId: ASSIGNMENT_ID,
      itemId: 'a',
      error: { message: 'rpc exploded' },
    });
    // A failed write must not bust the cache.
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });

  it("surfaces a generic error when the teacher's tick fails", async () => {
    mockGetUserWithRolesSSR.mockResolvedValue(asTeacher);
    fetchRow();
    mockWriteResult.mockResolvedValue({ error: { message: 'row is locked' } });

    const result = await toggleChecklistItemAction(ASSIGNMENT_ID, 'b', true);

    expect(result).toEqual({ error: 'Failed to update checklist' });
    expect(mockRpc).toHaveBeenCalled();
    expect(mockLogError).toHaveBeenCalled();
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });
});
