import { z } from 'zod';

/**
 * What the teacher says about a lesson whose time has passed. `not_held_billable`:
 * it did not take place and still uses up a paid lesson.
 */
export const AttendanceOutcomeEnum = z.enum(['held', 'not_held', 'not_held_billable']);
export type AttendanceOutcome = z.infer<typeof AttendanceOutcomeEnum>;

export const LessonAttendanceSchema = z.object({
  lessonId: z.string().uuid(),
  outcome: AttendanceOutcomeEnum,
  /** The answer the page showed, when the teacher corrects one. */
  from: AttendanceOutcomeEnum.optional(),
});
export type LessonAttendanceInput = z.infer<typeof LessonAttendanceSchema>;
