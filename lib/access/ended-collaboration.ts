import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database.types';

type Client = SupabaseClient<Database>;

/** Any row about one teacher and one student: a lesson, a piece of homework. */
export type TeacherStudentPair = { teacher_id: string; student_id: string };

/** The ids travel in the request's address, which has a length limit. */
const STUDENTS_PER_REQUEST = 100;

const pairKey = ({ teacher_id, student_id }: TeacherStudentPair) => `${teacher_id}:${student_id}`;

async function readEndedPairs(client: Client, pairs: TeacherStudentPair[]): Promise<Set<string>> {
  const studentIds = Array.from(new Set(pairs.map((pair) => pair.student_id)));
  const ended = new Set<string>();
  const active = new Set<string>();
  for (let from = 0; from < studentIds.length; from += STUDENTS_PER_REQUEST) {
    const { data, error } = await client
      .from('teacher_student_links')
      .select('teacher_id, student_id, ended_at')
      .in('student_id', studentIds.slice(from, from + STUDENTS_PER_REQUEST));
    if (error) throw new Error(`teacher_student_links could not be read: ${error.message}`);
    for (const link of data) (link.ended_at === null ? active : ended).add(pairKey(link));
  }
  // A collaboration that was started again is not an ended one.
  for (const key of active) ended.delete(key);
  return ended;
}

/**
 * The rows whose collaboration has not ended. For code that writes to people on
 * its own (reminders, notices): after an end neither side hears about the old
 * lessons and homework (owner decision 2026-12-24).
 *
 * "Ended" = the pair has links in `teacher_student_links` and none is active.
 * That is narrower than "does not teach" (`teachesStudent`): homework an admin
 * gives to a student they never taught has no link at all, and is not ended.
 *
 * Pass the service-role client: a caller's own one sees only their links.
 * Throws when the links cannot be read, so that a job reports a failure
 * instead of quietly reminding nobody.
 */
export async function withoutEndedPairs<T extends TeacherStudentPair>(
  client: Client,
  rows: T[]
): Promise<T[]> {
  const ended = await readEndedPairs(client, rows);
  return rows.filter((row) => !ended.has(pairKey(row)));
}

/** {@link withoutEndedPairs} for one row. */
export async function hasCollaborationEnded(
  client: Client,
  pair: TeacherStudentPair
): Promise<boolean> {
  return (await readEndedPairs(client, [pair])).has(pairKey(pair));
}
