/**
 * LessonSchema Tests
 *
 * Tests validation for lesson-related Zod schemas:
 * - LessonSchema (full lesson validation)
 * - LessonInputSchema (create operations)
 * - LessonStatusEnum (status values)
 * - SongStatusEnum and LessonSongStatusEnum (song status in repertoire and lessons)
 * - LessonSongSchema (lesson-song relationship)
 *
 * @see schemas/LessonSchema.ts
 */

import { Constants } from '@/types/database.types';
import {
  LessonSchema,
  LessonInputSchema,
  LessonStatusEnum,
  LessonFormatEnum,
  SongStatusEnum,
  LessonSongStatusEnum,
  LessonSongSchema,
} from '../LessonSchema';

describe('LessonSchema', () => {
  const validStudentId = '550e8400-e29b-41d4-a716-446655440001';
  const validTeacherId = '550e8400-e29b-41d4-a716-446655440002';
  const songId = '550e8400-e29b-41d4-a716-446655440003';
  const lessonId = '550e8400-e29b-41d4-a716-446655440000';

  describe('status lists', () => {
    const dbEnums = Constants.public.Enums;

    it.each([
      ['lesson statuses', LessonStatusEnum.options, dbEnums.lesson_status],
      ['repertoire song statuses', SongStatusEnum.options, dbEnums.song_progress_status],
      ['lesson song statuses', LessonSongStatusEnum.options, dbEnums.lesson_song_status],
    ])('offers exactly the %s of the database', (_list, offered, stored) => {
      expect([...offered].sort()).toEqual([...stored].sort());
    });

    it('offers a lesson in person or by video', () => {
      expect(LessonFormatEnum.options).toEqual(['in_person', 'video']);
    });
  });

  describe('LessonInputSchema', () => {
    const validLessonInput = {
      student_id: validStudentId,
      teacher_id: validTeacherId,
      scheduled_at: '2024-01-15T10:00:00Z',
    };

    const refusals = (change: Record<string, unknown>) =>
      LessonInputSchema.safeParse({ ...validLessonInput, ...change }).error?.issues.map((issue) => [
        issue.path.join('.'),
        issue.message,
      ]);

    it('keeps every field a caller may set', () => {
      const full = {
        ...validLessonInput,
        title: 'Guitar Basics Lesson 1',
        notes: 'Focus on chord transitions',
        date: '2024-01-15',
        start_time: '10:00',
        status: 'COMPLETED',
        duration_minutes: 45,
        format: 'video',
        song_ids: [songId],
      };

      expect(LessonInputSchema.parse(full)).toEqual(full);
    });

    it('adds nothing that was not sent: no status, no length', () => {
      expect(LessonInputSchema.parse(validLessonInput)).toStrictEqual(validLessonInput);
    });

    it('takes null to clear the title and the notes', () => {
      const cleared = { ...validLessonInput, title: null, notes: null };

      expect(LessonInputSchema.parse(cleared)).toEqual(cleared);
    });

    it.each([
      ['student_id', 'Validation.selectStudent', 'Validation.studentMustBeValidUser'],
      ['teacher_id', 'Validation.selectTeacher', 'Validation.teacherMustBeValidUser'],
    ])('asks to pick a %s before it says an empty one is not a user', (field, ask, invalid) => {
      expect(refusals({ [field]: '' })).toEqual([
        [field, ask],
        [field, invalid],
      ]);
    });

    it.each([
      ['student_id', 'not-a-uuid', 'Validation.studentMustBeValidUser'],
      ['teacher_id', 'not-a-uuid', 'Validation.teacherMustBeValidUser'],
      ['scheduled_at', '', 'Validation.scheduledDateTimeRequired'],
      ['title', '', 'Validation.titleRequired'],
      ['duration_minutes', 14, 'Validation.durationMinLength'],
      ['duration_minutes', 181, 'Validation.durationMaxLength'],
      ['duration_minutes', 45.5, 'Validation.durationWholeNumber'],
    ])('refuses %s = %p with %s', (field, value, message) => {
      expect(refusals({ [field]: value })).toContainEqual([field, message]);
    });

    it.each([15, 180])('takes a lesson of %i minutes', (duration_minutes) => {
      expect(refusals({ duration_minutes })).toBeUndefined();
    });

    it.each([
      ['status', 'INVALID'],
      ['format', 'phone'],
    ])('refuses a %s it does not know', (field, value) => {
      expect(refusals({ [field]: value })?.map(([path]) => path)).toEqual([field]);
    });

    it('refuses a song that is not an id', () => {
      expect(refusals({ song_ids: ['not-a-uuid'] })?.map(([path]) => path)).toEqual(['song_ids.0']);
    });
  });

  describe('LessonSchema', () => {
    const lesson = { student_id: validStudentId, teacher_id: validTeacherId };

    it('keeps the fields of a stored lesson', () => {
      const stored = {
        ...lesson,
        id: lessonId,
        lesson_number: 1,
        title: 'First Lesson',
        notes: 'Introduction',
        status: 'COMPLETED',
        duration_minutes: 60,
        format: 'in_person',
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z',
      };

      expect(LessonSchema.parse(stored)).toEqual(stored);
    });

    it('makes a lesson without a status scheduled', () => {
      expect(LessonSchema.parse(lesson).status).toBe('SCHEDULED');
    });

    it('takes a lesson that has no number yet', () => {
      expect(LessonSchema.parse({ ...lesson, lesson_number: null }).lesson_number).toBeNull();
    });

    it.each([
      ['lesson_number', 0],
      ['duration_minutes', 14],
      ['duration_minutes', 181],
    ])('refuses %s = %i', (field, value) => {
      const result = LessonSchema.safeParse({ ...lesson, [field]: value });

      expect(result.error?.issues.map((issue) => issue.path)).toEqual([[field]]);
    });
  });

  describe('LessonSongSchema', () => {
    const link = { lesson_id: lessonId, song_id: songId };

    it('starts a song as to_learn when no status is sent', () => {
      expect(LessonSongSchema.parse(link)).toEqual({ ...link, song_status: 'to_learn' });
    });

    it('keeps the status that was sent', () => {
      expect(LessonSongSchema.parse({ ...link, song_status: 'mastered' }).song_status).toBe(
        'mastered'
      );
    });

    it.each(['lesson_id', 'song_id'])('refuses a %s that is not an id', (field) => {
      const result = LessonSongSchema.safeParse({ ...link, [field]: 'not-a-uuid' });

      expect(result.error?.issues.map((issue) => issue.path)).toEqual([[field]]);
    });
  });
});
