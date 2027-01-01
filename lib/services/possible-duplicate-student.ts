import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';

import { getTeacherStudentIds } from '@/lib/access/teacher-student-check';
import { createLogger } from '@/lib/logger';
import type { Database } from '@/types/database.types';

const log = createLogger('possible-duplicate-student');

export interface PossibleDuplicate {
  /** The student the teacher already has. */
  id: string;
  fullName: string;
  sameBy: 'name' | 'phone';
}

/** "  Jan   KOWALSKI" and "Jan Kowalski" are one name. */
const nameKey = (name: string | null) =>
  (name ?? '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('pl');

const PHONE_DIGITS = 9;
/** The last nine digits, so "+48 600 100 200" is "600100200"; null for anything shorter. */
function phoneKey(phone: string | null): string | null {
  const digits = (phone ?? '').replace(/\D/g, '');
  return digits.length >= PHONE_DIGITS ? digits.slice(-PHONE_DIGITS) : null;
}

/**
 * Another student of this teacher with the same name or phone number as
 * `studentId`, or null. Only a hint for a warning (owner decision on #2718):
 * two people may share a name, a parent's number may stand on two children.
 * Nothing is merged and nobody is refused.
 *
 * Only the teacher's own students are looked at, so the answer names nobody they
 * cannot see. Never throws: a warning must not stop a booking or a new student.
 */
export async function findPossibleDuplicate(
  client: SupabaseClient<Database>,
  teacherId: string,
  studentId: string
): Promise<PossibleDuplicate | null> {
  try {
    const ids = await getTeacherStudentIds(client, teacherId);
    const { data, error } = await client
      .from('profiles')
      .select('id, full_name, phone')
      .in('id', [...new Set([...ids, studentId])])
      .is('deleted_at', null)
      .order('created_at');
    if (error) throw new Error(`students could not be read (${error.code})`);

    const added = data.find((row) => row.id === studentId);
    if (!added) return null;
    const others = data.filter((row) => row.id !== studentId);
    const name = nameKey(added.full_name);
    const phone = phoneKey(added.phone);

    const sameName = name ? others.find((row) => nameKey(row.full_name) === name) : undefined;
    const match = sameName ?? (phone ? others.find((row) => phoneKey(row.phone) === phone) : null);
    if (!match) return null;
    return {
      id: match.id,
      fullName: match.full_name?.trim() ?? '',
      sameBy: sameName ? 'name' : 'phone',
    };
  } catch (error) {
    log.error('The check for a duplicate student failed', { error, studentId });
    return null;
  }
}
