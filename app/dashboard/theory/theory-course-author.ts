type Caller = { isAdmin: boolean; isTeacher: boolean; profileId: string | null };

/**
 * Who changes a course, its chapters and who reads it: its author or an admin.
 * Another teacher only reads it. The database decides (tc_*, tl_*, tca_*); this
 * says what a screen offers.
 */
export function mayEditCourse(
  { isAdmin, isTeacher, profileId }: Caller,
  course: { created_by: string | null }
): boolean {
  return isAdmin || (isTeacher && profileId !== null && course.created_by === profileId);
}
