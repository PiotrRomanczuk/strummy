/**
 * Grid templates for the assignments `DataList`s, fed in as the `--cols`
 * custom property (a runtime-composed Tailwind class would compile to nothing).
 */

/** Teacher board: student · task, progress, due, status. */
export const TEACHER_TEMPLATE = 'minmax(0, 1fr) 150px 96px 120px';

/** Student rail (a 320px column beside the open assignment): task, status. */
export const STUDENT_TEMPLATE = 'minmax(0, 1fr) auto';
