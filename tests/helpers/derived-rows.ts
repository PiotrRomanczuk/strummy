import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Rows the database writes on a spec's behalf when it seeds a lesson or a
 * lesson song: the teacher↔student link (trigger on `lessons`) and the
 * student's repertoire entry (trigger on `lesson_songs`). Deleting the lesson
 * or the song does not remove them when the student and the song are seeded
 * rows that outlive the spec, so the leak check finds them.
 *
 * Call before seeding; call the returned function in `afterAll`, after the
 * lessons are deleted. It deletes only the pairs that did not exist before.
 */
export async function trackDerivedRows(
  db: SupabaseClient,
  studentIds: string[]
): Promise<() => Promise<void>> {
  const [links, repertoire] = await Promise.all([
    db.from('teacher_student_links').select('id').in('student_id', studentIds),
    db.from('student_repertoire').select('id').in('student_id', studentIds),
  ]);
  if (links.error) throw new Error(`track links: ${links.error.message}`);
  if (repertoire.error) throw new Error(`track repertoire: ${repertoire.error.message}`);
  const knownLinks = new Set((links.data ?? []).map((row) => row.id as string));
  const knownRepertoire = new Set((repertoire.data ?? []).map((row) => row.id as string));

  return async () => {
    for (const [table, known] of [
      ['teacher_student_links', knownLinks],
      ['student_repertoire', knownRepertoire],
    ] as const) {
      const { data } = await db.from(table).select('id').in('student_id', studentIds);
      const fresh = (data ?? []).map((row) => row.id as string).filter((id) => !known.has(id));
      if (fresh.length) await db.from(table).delete().in('id', fresh);
    }
  };
}
