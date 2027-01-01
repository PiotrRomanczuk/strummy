import { createClient } from '@/lib/supabase/server';
import { createLogger } from '@/lib/logger';
import { getChildTeacherNames } from '@/lib/services/parent-teacher-names-queries';

import { getNextExpiry } from './next-expiry';
import { packagePriceCents } from './package-price';
import { getStudentAccount, type StudentAccount } from './student-account-queries';
import { summariseAccounts, type BillingSummary } from './family-billing.helpers';

const log = createLogger('family-billing-queries');

/** A package on the teacher's price list, priced for this student. */
export type PriceListItem = {
  id: string;
  name: string;
  lessonCount: number;
  priceCents: number;
  /** Days from the payment; null: no limit. */
  validDays: number | null;
};

/** A student's account with one of their teachers, and what that teacher sells. */
export type TeacherAccount = StudentAccount & {
  teacherId: string;
  teacherName: string | null;
  priceList: PriceListItem[];
  /** Where to send a transfer; only while something is unpaid. */
  transferInstructions: string | null;
  /** The first day on which unused lessons will be lost; null: none will. */
  nextExpiry: string | null;
};

export type FamilyBilling = { accounts: TeacherAccount[] };

/**
 * The student's or parent's view of one student's billing, one account per
 * teacher: a balance is never shared between teachers. RLS shows the student
 * (or the parent, through `is_child_of_parent`) only their own rows, and only
 * the active price list of teachers they have lessons with.
 */
export async function getFamilyBilling(studentId: string): Promise<FamilyBilling> {
  const { all, current } = await getTeacherIds(studentId);
  const [accounts, names, priceLists, transfers] = await Promise.all([
    Promise.all(all.map((teacherId) => getStudentAccount(studentId, teacherId))),
    getTeacherNames(studentId, all),
    getPriceLists(current),
    getTransferInstructions(studentId),
  ]);
  const expiries = await Promise.all(
    all.map((teacherId, i) => getNextExpiry(studentId, teacherId, accounts[i].purchases))
  );
  return {
    accounts: all
      .map((teacherId, i) => ({
        ...accounts[i],
        teacherId,
        teacherName: names.get(teacherId) ?? null,
        transferInstructions: transfers.get(teacherId) ?? null,
        nextExpiry: expiries[i],
        priceList: (priceLists.get(teacherId) ?? []).map((pkg) => ({
          ...pkg,
          priceCents: packagePriceCents({ ...pkg, lessonRate: accounts[i].lessonRate }),
        })),
      }))
      .sort((a, b) => (a.teacherName ?? '').localeCompare(b.teacherName ?? '')),
  };
}

/** The few numbers a home card needs. Null when billing was never used for this student. */
export async function getBillingSummary(studentId: string): Promise<BillingSummary | null> {
  const { all } = await getTeacherIds(studentId);
  return summariseAccounts(
    await Promise.all(all.map((teacherId) => getStudentAccount(studentId, teacherId)))
  );
}

/**
 * Teachers this student has lessons with (`current`), and everyone they ever
 * settled with (`all`): a balance does not vanish with the last lesson.
 */
async function getTeacherIds(studentId: string): Promise<{ all: string[]; current: string[] }> {
  const supabase = await createClient();
  const [lessons, entries, sales] = await Promise.all([
    supabase
      .from('lessons')
      .select('teacher_id')
      .eq('student_id', studentId)
      .is('deleted_at', null),
    supabase.from('lesson_credit_entries').select('teacher_id').eq('student_id', studentId),
    supabase.from('package_purchases').select('teacher_id').eq('student_id', studentId),
  ]);
  for (const { error } of [lessons, entries, sales]) {
    if (error) log.error('Failed to load the teachers of a student', { error });
  }
  const idsOf = (rows: { teacher_id: string }[] | null) => (rows ?? []).map((r) => r.teacher_id);
  const current = [...new Set(idsOf(lessons.data))];
  return { current, all: [...new Set([...current, ...idsOf(entries.data), ...idsOf(sales.data)])] };
}

/** A student reads their teachers' cards; a parent gets the names through an RPC. */
async function getTeacherNames(studentId: string, ids: string[]): Promise<Map<string, string>> {
  if (ids.length < 2) return new Map(); // One teacher needs no heading.
  const supabase = await createClient();
  const { data } = await supabase.from('teacher_cards').select('id, full_name').in('id', ids);
  const named = (data ?? []).flatMap((p) =>
    p.id && p.full_name ? [[p.id, p.full_name] as const] : []
  );
  if (named.length === ids.length) return new Map(named);
  // The names that could be read stay, whatever the RPC answers for the rest.
  return new Map([...(await getChildTeacherNames(studentId)), ...named]);
}

/** The settings row is the teacher's; this RPC gives out one text, per teacher with an unpaid sale. */
async function getTransferInstructions(studentId: string): Promise<Map<string, string>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('transfer_instructions_for', {
    p_student_id: studentId,
  });
  if (error) log.error('Failed to load the transfer details', { error });
  return new Map(
    (data ?? []).map((row: { teacher_id: string; instructions: string }) => [
      row.teacher_id,
      row.instructions,
    ])
  );
}

/**
 * Active packages of these teachers. Filtered by teacher, not only by RLS: a
 * parent may read the price lists of every child's teacher, and one child's
 * page should not show another child's teacher.
 */
async function getPriceLists(teacherIds: string[]): Promise<Map<string, PriceListItem[]>> {
  const lists = new Map<string, PriceListItem[]>();
  if (teacherIds.length === 0) return lists;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('lesson_packages')
    .select('id, teacher_id, name, lesson_count, price_cents, valid_days')
    .in('teacher_id', teacherIds)
    .eq('is_active', true)
    .order('lesson_count', { ascending: true });
  if (error) log.error('Failed to load the price list', { error });
  for (const pkg of data ?? []) {
    const item = {
      id: pkg.id,
      name: pkg.name,
      lessonCount: pkg.lesson_count,
      priceCents: pkg.price_cents,
      validDays: pkg.valid_days,
    };
    lists.set(pkg.teacher_id, [...(lists.get(pkg.teacher_id) ?? []), item]);
  }
  return lists;
}
