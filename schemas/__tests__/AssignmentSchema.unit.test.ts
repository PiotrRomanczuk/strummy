/**
 * AssignmentSchema Tests
 *
 * Tests validation for assignment-related Zod schemas:
 * - AssignmentInputSchema (create operations)
 * - AssignmentUpdateSchema (partial updates)
 * - AssignmentStatusEnum (status values)
 * - AssignmentFilterSchema (filtering)
 * - validateStatusTransition (status state machine)
 *
 * @see schemas/AssignmentSchema.ts
 */

import { Constants } from '@/types/database.types';
import {
  AssignmentInputSchema,
  AssignmentUpdateSchema,
  AssignmentStatusEnum,
  AssignmentFilterSchema,
  AssignmentSortSchema,
  validateStatusTransition,
  VALID_STATUS_TRANSITIONS,
  sanitizeChecklist,
  ChordDrillSchema,
  ChordDrillResultSchema,
} from '../AssignmentSchema';

const validTeacherId = '550e8400-e29b-41d4-a716-446655440001';
const validStudentId = '550e8400-e29b-41d4-a716-446655440002';
const validAssignmentId = '550e8400-e29b-41d4-a716-446655440000';
const lessonId = '550e8400-e29b-41d4-a716-446655440003';
const songId = '550e8400-e29b-41d4-a716-446655440004';

describe('AssignmentSchema', () => {
  describe('AssignmentStatusEnum', () => {
    it('offers exactly the statuses of the database', () => {
      expect([...AssignmentStatusEnum.options].sort()).toEqual(
        [...Constants.public.Enums.assignment_status].sort()
      );
    });
  });

  describe('AssignmentInputSchema', () => {
    const minimal = {
      title: 'Practice chord transitions',
      teacher_id: validTeacherId,
      student_id: validStudentId,
    };

    it('keeps every field a caller may set', () => {
      const full = {
        ...minimal,
        description: 'Focus on smooth transitions between C and G chords',
        due_date: '2024-01-20T00:00:00Z',
        lesson_id: lessonId,
        song_id: songId,
        status: 'in_progress',
        checklist: [{ id: '1', text: 'Play slowly', done: false }],
        chord_drill: { chord_ids: ['C-open'] },
        daily_target_minutes: 15,
        submission_type: 'video',
      };

      expect(AssignmentInputSchema.parse(full)).toEqual(full);
    });

    it('adds nothing that was not sent: no status, no checklist', () => {
      expect(AssignmentInputSchema.parse(minimal)).toStrictEqual(minimal);
    });

    it('takes null for the lesson, the song, the drill and the daily target', () => {
      const cleared = {
        ...minimal,
        lesson_id: null,
        song_id: null,
        chord_drill: null,
        daily_target_minutes: null,
      };

      expect(AssignmentInputSchema.parse(cleared)).toEqual(cleared);
    });

    it('takes a title of 200 characters and a description of 2000', () => {
      const longest = { ...minimal, title: 'a'.repeat(200), description: 'a'.repeat(2000) };

      expect(AssignmentInputSchema.safeParse(longest).success).toBe(true);
    });

    it.each([
      ['title', ''],
      ['title', 'a'.repeat(201)],
      ['description', 'a'.repeat(2001)],
      ['teacher_id', 'not-a-uuid'],
      ['student_id', 'not-a-uuid'],
      ['due_date', 'not-a-date'],
    ])('refuses a wrong %s (case %#)', (field, value) => {
      const result = AssignmentInputSchema.safeParse({ ...minimal, [field]: value });

      expect(result.error?.issues.map((issue) => issue.path)).toEqual([[field]]);
    });

    it('says that a title is required', () => {
      const result = AssignmentInputSchema.safeParse({ ...minimal, title: '' });

      expect(result.error?.issues[0].message).toBe('Title is required');
    });
  });

  describe('AssignmentUpdateSchema', () => {
    it.each([{}, { id: 'not-a-uuid' }])('refuses an update without a real id: %p', (id) => {
      const result = AssignmentUpdateSchema.safeParse({ ...id, title: 'Updated Title' });

      expect(result.error?.issues.map((issue) => issue.path)).toEqual([['id']]);
    });

    it('leaves a partial update partial, so nothing else gets overwritten', () => {
      const update = { id: validAssignmentId, status: 'completed' };

      expect(AssignmentUpdateSchema.parse(update)).toStrictEqual(update);
    });
  });

  describe('AssignmentFilterSchema', () => {
    it('keeps every filter the list route passes', () => {
      const filters = {
        teacher_id: validTeacherId,
        student_id: validStudentId,
        lesson_id: lessonId,
        song_id: songId,
        status: 'in_progress',
        search: 'guitar',
        due_date_from: '2024-01-01T00:00:00Z',
        due_date_to: '2024-01-31T23:59:59Z',
      };

      expect(AssignmentFilterSchema.parse(filters)).toEqual(filters);
    });

    it.each([
      ['teacher_id', 'me'],
      ['status', 'done'],
      ['due_date_from', 'yesterday'],
    ])('refuses a wrong %s', (field, value) => {
      const result = AssignmentFilterSchema.safeParse({ [field]: value });

      expect(result.error?.issues.map((issue) => issue.path)).toEqual([[field]]);
    });
  });

  describe('AssignmentSortSchema', () => {
    it('sorts by the due date, ascending, unless told otherwise', () => {
      expect(AssignmentSortSchema.parse({})).toEqual({ field: 'due_date', direction: 'asc' });
    });

    it.each(['due_date', 'created_at', 'updated_at', 'title', 'status'])('sorts by %s', (field) => {
      expect(AssignmentSortSchema.parse({ field, direction: 'desc' })).toEqual({
        field,
        direction: 'desc',
      });
    });

    it('refuses a column the list cannot sort by', () => {
      expect(AssignmentSortSchema.safeParse({ field: 'teacher_id' }).success).toBe(false);
    });
  });

  describe('VALID_STATUS_TRANSITIONS', () => {
    it('should define transitions for every status enum member', () => {
      expect(Object.keys(VALID_STATUS_TRANSITIONS).sort()).toEqual(
        [...AssignmentStatusEnum.options].sort()
      );
    });

    it('should let a completed one go back to work only, and keep cancelled terminal', () => {
      expect(VALID_STATUS_TRANSITIONS.completed).toEqual(['in_progress']);
      expect(VALID_STATUS_TRANSITIONS.cancelled).toEqual([]);
    });
  });

  describe('validateStatusTransition', () => {
    it('should allow a no-op transition to the same status', () => {
      expect(validateStatusTransition('completed', 'completed')).toEqual({ valid: true });
      expect(validateStatusTransition('not_started', 'not_started')).toEqual({ valid: true });
    });

    it.each([
      ['not_started', 'in_progress'],
      ['not_started', 'cancelled'],
      ['in_progress', 'completed'],
      ['in_progress', 'cancelled'],
      ['overdue', 'in_progress'],
      ['overdue', 'completed'],
      ['overdue', 'cancelled'],
      ['completed', 'in_progress'],
    ])('should allow %s -> %s', (from, to) => {
      expect(validateStatusTransition(from, to)).toEqual({ valid: true });
    });

    it('should reject an unknown current status', () => {
      const result = validateStatusTransition('archived', 'completed');
      expect(result.valid).toBe(false);
      expect(result.error).toBe('Unknown current status: archived');
    });

    it('should reject a disallowed transition and list the allowed targets', () => {
      const result = validateStatusTransition('not_started', 'completed');
      expect(result.valid).toBe(false);
      expect(result.error).toBe(
        'Invalid status transition: not_started → completed. Allowed: in_progress, cancelled'
      );
    });

    it('should reject cancelling a completed one', () => {
      const result = validateStatusTransition('completed', 'cancelled');
      expect(result.valid).toBe(false);
      expect(result.error).toBe(
        'Invalid status transition: completed → cancelled. Allowed: in_progress'
      );
    });

    it('should reject leaving the terminal cancelled state', () => {
      const result = validateStatusTransition('cancelled', 'not_started');
      expect(result.valid).toBe(false);
      expect(result.error).toBe(
        'Invalid status transition: cancelled → not_started. Allowed: none (terminal state)'
      );
    });

    it('should reject transitioning to an unknown target status', () => {
      const result = validateStatusTransition('in_progress', 'archived');
      expect(result.valid).toBe(false);
      expect(result.error).toContain('Invalid status transition: in_progress → archived');
    });
  });
});

describe('sanitizeChecklist', () => {
  const item = (id: string, text: string, done = false) => ({ id, text, done });

  it('trims item text', () => {
    expect(sanitizeChecklist([item('1', '  Practice scales  ')])).toEqual([
      item('1', 'Practice scales'),
    ]);
  });

  it('drops rows that are blank or whitespace-only', () => {
    const result = sanitizeChecklist([
      item('1', 'Keep me'),
      item('2', ''),
      item('3', '   '),
      item('4', '\t\n'),
    ]);

    expect(result).toEqual([item('1', 'Keep me')]);
  });

  it('preserves the done flag and any extra fields', () => {
    expect(sanitizeChecklist([item('1', ' Done thing ', true)])).toEqual([
      item('1', 'Done thing', true),
    ]);
  });

  it('returns an empty array for an empty checklist', () => {
    expect(sanitizeChecklist([])).toEqual([]);
  });
});

describe('ChordDrillSchema (ASG-4)', () => {
  it('accepts 1..30 chord ids', () => {
    expect(ChordDrillSchema.safeParse({ chord_ids: ['C-open'] }).success).toBe(true);
    expect(ChordDrillSchema.safeParse({ chord_ids: ['C-open', 'Am-open'] }).success).toBe(true);
  });

  it('rejects an empty chord list', () => {
    expect(ChordDrillSchema.safeParse({ chord_ids: [] }).success).toBe(false);
  });

  it('rejects more than 30 chords', () => {
    const ids = Array.from({ length: 31 }, (_, i) => `chord-${i}`);
    expect(ChordDrillSchema.safeParse({ chord_ids: ids }).success).toBe(false);
  });

  it('rejects a non-array or missing chord_ids', () => {
    expect(ChordDrillSchema.safeParse({}).success).toBe(false);
    expect(ChordDrillSchema.safeParse({ chord_ids: 'C-open' }).success).toBe(false);
  });
});

describe('ChordDrillResultSchema (ASG-4)', () => {
  it('accepts a well-formed result', () => {
    expect(
      ChordDrillResultSchema.safeParse({
        score: 8,
        total: 10,
        completed_at: '2026-07-22T10:00:00Z',
      }).success
    ).toBe(true);
  });

  it('rejects a zero total', () => {
    expect(
      ChordDrillResultSchema.safeParse({ score: 0, total: 0, completed_at: 'x' }).success
    ).toBe(false);
  });
});
