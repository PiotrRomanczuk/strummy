import { canActOnStudent } from '@/lib/access/teacher-student-check';
import type { LessonBrief } from '@/schemas/LessonBriefSchema';
import { buildBrief, practiceWindowStart, songIds } from './lesson-brief-build';
import {
  lessonSongs,
  openAssignments,
  practiceSince,
  previousLesson,
  privateNotes,
  recentProgress,
  songsById,
} from './lesson-brief-queries';
import { findStudent, type Admin } from './lesson-transcript-matching';

export type LessonBriefInput = {
  studentEmail: string;
  /** ISO time of the upcoming lesson; the brief describes what happened before it. */
  at: string;
  teacherProfileId: string;
  isAdmin: boolean;
};

export type LessonBriefError = { error: 'student_not_found' | 'not_your_student' };

/**
 * The teacher's crib sheet about a student before a lesson: the previous
 * lesson with its songs, open assignments, practice since then, the latest
 * tempo per song part and the teacher's private notes. A teacher gets only a
 * student they teach, and only their own lessons and assignments with them.
 */
export async function getLessonBrief(
  admin: Admin,
  input: LessonBriefInput
): Promise<LessonBrief | LessonBriefError> {
  const student = await findStudent(admin, input.studentEmail);
  if (!student) return { error: 'student_not_found' };
  const actor = { profileId: input.teacherProfileId, isAdmin: input.isAdmin };
  if (!(await canActOnStudent(admin, actor, student.id))) return { error: 'not_your_student' };

  const scope = {
    studentId: student.id,
    teacherId: input.isAdmin ? null : input.teacherProfileId,
    at: input.at,
  };
  const lesson = await previousLesson(admin, scope);
  const since = practiceWindowStart(input.at, lesson);
  const [songsOfLesson, assignments, practice, progress, notes] = await Promise.all([
    lesson ? lessonSongs(admin, lesson.id) : Promise.resolve([]),
    openAssignments(admin, scope),
    practiceSince(admin, student.id, since, input.at),
    recentProgress(admin, student.id, input.at),
    privateNotes(admin, student.id),
  ]);
  const rows = {
    student,
    at: input.at,
    practiceSince: since,
    lesson,
    lessonSongs: songsOfLesson,
    assignments,
    practice,
    progress,
    privateNotes: notes,
  };
  return buildBrief({ ...rows, songs: await songsById(admin, songIds(rows)) });
}
