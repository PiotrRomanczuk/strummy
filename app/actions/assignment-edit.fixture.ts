/** Shared by assignment-edit.create.test.ts and assignment-edit.update.test.ts. */
import type { AssignmentFormValues } from './assignment-edit';

// Deliberately DIFFERENT ids: teacher_id is a profiles.id, and writing the
// auth id there is the bug these tests guard.
export const TEACHER_AUTH_ID = 'auth-223e4567-e89b-12d3-a456-426614174111';
export const TEACHER_ID = '223e4567-e89b-12d3-a456-426614174111';
export const OTHER_TEACHER_ID = '333e4567-e89b-12d3-a456-426614174222';
export const STUDENT_ID = '123e4567-e89b-12d3-a456-426614174000';
export const ASSIGNMENT_ID = '423e4567-e89b-12d3-a456-426614174333';
export const SONG_ID = '523e4567-e89b-12d3-a456-426614174444';
export const LESSON_ID = '623e4567-e89b-12d3-a456-426614174555';

export const asTeacher = {
  user: { id: TEACHER_AUTH_ID },
  profileId: TEACHER_ID,
  isAdmin: false,
  isTeacher: true,
  isStudent: false,
  isDevelopment: false,
};
export const asAdmin = { ...asTeacher, isAdmin: true, isTeacher: false };

export const validValues: AssignmentFormValues = {
  studentId: STUDENT_ID,
  title: 'Practise the C–Am–F–G loop',
};
