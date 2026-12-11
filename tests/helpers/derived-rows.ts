import type { SupabaseClient } from '@supabase/supabase-js';

/** What a spec is about to seed: lessons of one teacher for these students, with these songs. */
export type DerivedScope = { teacherId: string; studentIds: string[]; songIds?: string[] };

type Key = {
  table: 'teacher_student_links' | 'student_repertoire';
  column: string;
  values: string[];
};

/**
 * Rows the database writes on a spec's behalf when it seeds a lesson or a
 * lesson song: the teacher↔student link (trigger on `lessons`) and the
 * student's repertoire entry (trigger on `lesson_songs`). Deleting the lesson
 * or the song does not remove them when the student and the song are seeded
 * rows that outlive the spec, so the leak check finds them.
 *
 * Call before seeding; call the returned function in `afterAll`, after the
 * lessons are deleted. It deletes only rows of exactly this scope — this
 * teacher's links to these students, these students' entries for these
 * songs — that did not exist before, so rows other specs write for other
 * teachers or songs in the meantime are left alone.
 */
export async function trackDerivedRows(
  db: SupabaseClient,
  scope: DerivedScope
): Promise<() => Promise<void>> {
  const keys: Key[] = [
    { table: 'teacher_student_links', column: 'teacher_id', values: [scope.teacherId] },
  ];
  if (scope.songIds?.length) {
    keys.push({ table: 'student_repertoire', column: 'song_id', values: scope.songIds });
  }
  const select = (key: Key) =>
    db.from(key.table).select('id').in('student_id', scope.studentIds).in(key.column, key.values);

  const known = await Promise.all(
    keys.map(async (key) => {
      const { data, error } = await select(key);
      if (error) throw new Error(`track ${key.table}: ${error.message}`);
      return new Set((data ?? []).map((row) => row.id as string));
    })
  );

  return async () => {
    for (const [index, key] of keys.entries()) {
      const { data } = await select(key);
      const fresh = (data ?? [])
        .map((row) => row.id as string)
        .filter((id) => !known[index].has(id));
      if (fresh.length) await db.from(key.table).delete().in('id', fresh);
    }
  };
}
