import * as z from 'zod';

import { logger } from '@/lib/logger';
import { createClient } from '@/lib/supabase/server';

import { getStudentOptions, type StudentOption } from './lesson-form-data';
import { getSongPartLabels, getSongProgressMarks } from './song-part-progress';
import type { SongProgressMark } from './song-part-progress.helpers';

export interface SongCardProgressData {
  students: StudentOption[];
  /** Only a student from the viewer's own roster; anything else in the address is ignored. */
  studentId: string | null;
  /** Only a lesson of that student the viewer can read; anything else in the address is ignored. */
  lessonId: string | null;
  /**
   * The part labels marks are keyed by (`song_segments`), the same list the status is derived from — not the
   * card's parts, which are left out when the analysis does not fit. Empty = the song is marked as a whole;
   * null = the parts could not be read, so nothing may be marked.
   */
  partLabels: string[] | null;
  marks: SongProgressMark[];
}

const UUID = z.string().uuid();

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/** The lesson from the address, kept only when it is the student's and visible to the viewer (RLS). */
async function lessonOfStudent(
  lessonId: string,
  studentId: string,
  db?: Awaited<ReturnType<typeof createClient>>
): Promise<string | null> {
  const supabase = db ?? (await createClient());
  const { data, error } = await supabase
    .from('lessons')
    .select('id')
    .eq('id', lessonId)
    .eq('student_id', studentId)
    .is('deleted_at', null)
    .maybeSingle();
  if (error) logger.warn('[song-card-progress] lesson check failed', { lessonId });
  return data?.id ?? null;
}

/**
 * What the song card's progress panel needs (#1136): the teacher's students, the one picked in the address
 * (`?student=<id>&lesson=<id>`), the song's part labels and that student's marks for this song. Staff only;
 * RLS scopes every read.
 */
export async function getSongCardProgress(
  songId: string,
  viewer: { profileId: string; isAdmin: boolean },
  query: Record<string, string | string[] | undefined>,
  db?: Awaited<ReturnType<typeof createClient>>
): Promise<SongCardProgressData> {
  const [students, partLabels] = await Promise.all([
    getStudentOptions(viewer.profileId, viewer.isAdmin),
    getSongPartLabels(songId),
  ]);
  const wanted = one(query.student);
  const studentId = students.some((s) => s.id === wanted) ? (wanted ?? null) : null;
  if (!studentId) return { students, studentId: null, lessonId: null, partLabels, marks: [] };

  const lesson = UUID.safeParse(one(query.lesson));
  const [lessonId, marks] = await Promise.all([
    lesson.success ? lessonOfStudent(lesson.data, studentId, db) : null,
    getSongProgressMarks(studentId, songId),
  ]);
  return { students, studentId, lessonId, partLabels, marks };
}
