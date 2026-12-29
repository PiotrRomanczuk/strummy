import type { SupabaseClient } from '@supabase/supabase-js';

import { adminClient, getTeacherId } from './seed-ids';

/** Insert one row as the service role and return its id; a refused insert fails the spec. */
export async function insertRow(
  db: SupabaseClient,
  table: string,
  row: Record<string, unknown>
): Promise<string> {
  const { data, error } = await db.from(table).insert(row).select('id').single();
  if (error || !data) throw new Error(`seed ${table} failed: ${error?.message}`);
  return data.id as string;
}

/**
 * A student without an account who belongs to the seeded teacher. A spec that
 * counts or lists a student's rows needs one of its own: the shared student
 * account carries whatever the parallel specs are writing to it.
 *
 * Delete the profile in `afterAll` (`deleteOwnStudent`): lessons, homework,
 * repertoire and practice go with it. The name must not start with "E2E" —
 * the global teardown deletes those by prefix, also mid-run.
 */
export async function seedOwnStudent(
  fullName: string
): Promise<{ studentId: string; teacherId: string }> {
  if (/^e2e/i.test(fullName)) throw new Error('seedOwnStudent: do not start the name with "E2E"');
  const db = adminClient();
  const teacherId = await getTeacherId(db);
  const studentId = await insertRow(db, 'profiles', {
    full_name: fullName,
    is_student: true,
    is_shadow: true,
  });
  const { error } = await db
    .from('teacher_student_links')
    .insert({ teacher_id: teacherId, student_id: studentId, source: 'created' });
  if (error) throw new Error(`seed teacher_student_links failed: ${error.message}`);
  return { studentId, teacherId };
}

export async function deleteOwnStudent(studentId: string): Promise<void> {
  if (!studentId) return;
  const db = adminClient();
  const lessons = await db.from('lessons').delete().eq('student_id', studentId);
  if (lessons.error) throw new Error(`delete lessons of ${studentId}: ${lessons.error.message}`);
  const { error } = await db.from('profiles').delete().eq('id', studentId);
  if (error) throw new Error(`delete student ${studentId}: ${error.message}`);
}
