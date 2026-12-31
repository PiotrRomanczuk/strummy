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

/**
 * Who gives a course to students, sees their progress and answers them: whoever
 * may edit it, and for the published starter course every teacher, for the
 * students they teach. The database decides (`runs_theory_course_for`).
 */
export function mayGiveCourse(
  caller: Caller,
  course: { created_by: string | null; is_starter: boolean; is_published: boolean }
): boolean {
  return (
    mayEditCourse(caller, course) || (caller.isTeacher && course.is_starter && course.is_published)
  );
}
