/**
 * @jest-environment node
 */

import type { SupabaseClient } from '@supabase/supabase-js';

import { queueNotification } from '@/lib/services/notification-service';
import type { LessonDraftApply } from '@/schemas/LessonDraftApplySchema';

import { applyLessonDraft } from './lesson-transcript-draft-apply';

// What the database function writes: lesson-transcript-draft-apply.rls.test.ts.

jest.mock('@/lib/services/notification-service', () => ({ queueNotification: jest.fn() }));
jest.mock('@/lib/logger', () => ({
  createLogger: () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() }),
}));

const input: LessonDraftApply = {
  lessonTitle: 'Power chordy',
  notes: '## Piosenki\n- …',
  markCompleted: false,
  songs: [
    {
      songId: null,
      newSong: { title: 'Blitzkrieg Bop', author: 'Ramones' },
      status: 'to_learn',
      notes: '',
    },
  ],
  assignment: {
    title: 'Blitzkrieg Bop',
    description: '',
    checklist: ['Znajdź akordy'],
    songId: null,
    dueDate: null,
    dailyTargetMinutes: null,
    submissionType: 'self_report',
  },
  skills: [{ skillId: '44444444-4444-4444-8444-444444444444', status: 'developing', note: '' }],
};
const APPLIED = {
  outcome: 'applied',
  new_songs: 1,
  assignment_id: 'assignment-1',
  student_id: 'student-1',
};

function clientAnswering(data: unknown, error: { code: string; message: string } | null = null) {
  const rpc = jest.fn().mockResolvedValue({ data, error });
  return { supabase: { rpc } as unknown as SupabaseClient, rpc };
}

beforeEach(() => jest.clearAllMocks());

describe('applyLessonDraft', () => {
  it('writes everything with one call and tells the student about the homework', async () => {
    const { supabase, rpc } = clientAnswering(APPLIED);

    await expect(applyLessonDraft(supabase, 'lesson-1', input)).resolves.toEqual({
      ok: true,
      songs: 1,
      newSongs: 1,
      assignmentId: 'assignment-1',
      skills: 1,
    });

    expect(rpc).toHaveBeenCalledTimes(1);
    const checklist = [{ id: expect.any(String), text: 'Znajdź akordy', done: false }];
    expect(rpc).toHaveBeenCalledWith('apply_lesson_draft', {
      p_lesson_id: 'lesson-1',
      p_draft: { ...input, assignment: { ...input.assignment, checklist } },
    });
    expect(queueNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'assignment_created',
        recipientUserId: 'student-1',
        entityId: 'assignment-1',
      })
    );
  });

  it('is applied also when the student could not be told', async () => {
    jest.mocked(queueNotification).mockRejectedValueOnce(new Error('queue down'));
    const { supabase } = clientAnswering(APPLIED);
    await expect(applyLessonDraft(supabase, 'lesson-1', input)).resolves.toMatchObject({
      ok: true,
    });
  });

  it('tells nobody about homework the draft does not have', async () => {
    const { supabase, rpc } = clientAnswering({ ...APPLIED, assignment_id: null });
    await expect(
      applyLessonDraft(supabase, 'lesson-1', { ...input, assignment: null })
    ).resolves.toMatchObject({ ok: true, assignmentId: null });
    expect(rpc.mock.calls[0][1].p_draft.assignment).toBeNull();
    expect(queueNotification).not.toHaveBeenCalled();
  });

  it.each(['not_found', 'not_ready'])('passes on %s', async (outcome) => {
    const { supabase } = clientAnswering({ outcome });
    await expect(applyLessonDraft(supabase, 'lesson-1', input)).resolves.toMatchObject({
      ok: false,
      code: outcome,
    });
    expect(queueNotification).not.toHaveBeenCalled();
  });

  it('answers a failed write with a fixed text, not the one of the database', async () => {
    const { supabase } = clientAnswering(null, {
      code: '23503',
      message: 'violates foreign key constraint "student_skills_skill_id_fkey"',
    });
    await expect(applyLessonDraft(supabase, 'lesson-1', input)).resolves.toEqual({
      ok: false,
      code: 'write_failed',
      message: 'The draft was not saved and nothing was changed',
    });
    expect(queueNotification).not.toHaveBeenCalled();
  });
});
