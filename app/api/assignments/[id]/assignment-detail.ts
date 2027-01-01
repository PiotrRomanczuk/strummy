/** The caller's roles, as `withApiAuth` hands them over. */
export type AssignmentCallerRoles = {
  isAdmin: boolean;
  isTeacher: boolean;
  isStudent: boolean;
};

/** What `/api/assignments/[id]` answers with: the row and the people, lesson and song on it. */
export const ASSIGNMENT_DETAIL_SELECT = `
  *,
  teacher_profile:teacher_cards!assignments_teacher_id_fkey(id, email, full_name),
  student_profile:profiles!assignments_student_id_fkey(id, email, full_name),
  lesson:lessons(id, lesson_teacher_number, scheduled_at, status),
  song:songs(id, title, author)
`;
