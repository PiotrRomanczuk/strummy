/**
 * The Finanse page's read on the real dev stack, made by the people who make
 * it. Teacher A sold two packages to student A1 (one paid today, one unpaid
 * and overdue) and holds a +1 balance for them; teacher B has one unpaid sale
 * to student B1. A teacher must see only their own side, a student only their
 * own rows even when the page scope is widened to "admin".
 */
import {
  actAs,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';

import { addDays, warsawToday } from './billing-dates';
import { getTeacherFinance } from './teacher-finance-queries';

describeIfRls('teacher finance on the real database', () => {
  let fx: TwoTeacherFixture;

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    const { service, teacherA, teacherB, studentA1, studentB1 } = fx;
    const today = warsawToday(new Date());
    const sale = (teacher: string, student: string, values: Record<string, unknown>) =>
      seedRow(service, 'package_purchases', {
        teacher_id: teacher,
        student_id: student,
        payer_id: student,
        lesson_count: 4,
        ...values,
      });

    const paid = await sale(teacherA.id, studentA1.id, {
      description: 'RLS finanse zapłacony',
      amount_cents: 48000,
      status: 'paid',
      paid_at: new Date().toISOString(),
      due_on: today,
      payment_method: 'transfer',
    });
    await sale(teacherA.id, studentA1.id, {
      description: 'RLS finanse po terminie',
      amount_cents: 24000,
      due_on: addDays(today, -10),
    });
    await sale(teacherB.id, studentB1.id, {
      description: 'RLS finanse nauczyciela B',
      amount_cents: 99000,
      due_on: addDays(today, 5),
    });
    await sale(teacherB.id, studentB1.id, {
      description: 'RLS finanse wpływ nauczyciela B',
      amount_cents: 77000,
      status: 'paid',
      paid_at: new Date().toISOString(),
      payment_method: 'cash',
    });
    await seedRow(service, 'lesson_credit_entries', {
      teacher_id: teacherA.id,
      student_id: studentA1.id,
      delta: 1,
      reason: 'purchase',
      purchase_id: paid,
    });
  }, 60_000);

  afterAll(async () => {
    await fx?.cleanup();
  });

  it('gives teacher A their own sales, balances and totals, and nothing of B', async () => {
    await actAs(fx.teacherA);
    const finance = await getTeacherFinance({ profileId: fx.teacherA.id, isAdmin: false });

    expect(finance.hasLoadError).toBe(false);
    expect(finance.hasSales).toBe(true);
    expect(finance.inflowCents).toBe(48000);
    expect(finance.inflowCount).toBe(1);
    expect(finance.openCents).toBe(24000);
    expect(finance.overdueCount).toBe(1);
    expect(finance.oldestOverdueDays).toBe(10);
    expect(finance.due.map((sale) => sale.description)).toEqual(['RLS finanse po terminie']);
    expect(finance.due[0].studentId).toBe(fx.studentA1.id);
    expect(finance.ending.map((row) => [row.studentId, row.balance])).toEqual([
      [fx.studentA1.id, 1],
    ]);
    expect(finance.paid.map((sale) => [sale.description, sale.paymentMethod])).toEqual([
      ['RLS finanse zapłacony', 'transfer'],
    ]);
    expect(finance.students.map((row) => [row.studentId, row.state])).toEqual([
      [fx.studentA1.id, 'low'],
    ]);
    expect(finance.students[0].lastPayment?.amountCents).toBe(48000);
  });

  it("does not show teacher A's sales to teacher B, even when asked for A's scope", async () => {
    await actAs(fx.teacherB);
    const asA = await getTeacherFinance({ profileId: fx.teacherA.id, isAdmin: false });
    expect(asA.hasSales).toBe(false);
    expect(asA.due).toEqual([]);
    expect(asA.paid).toEqual([]);
    expect(asA.students).toEqual([]);

    const own = await getTeacherFinance({ profileId: fx.teacherB.id, isAdmin: false });
    expect(own.due.map((sale) => sale.description)).toEqual(['RLS finanse nauczyciela B']);
    expect(own.openCents).toBe(99000);
    expect(own.ending).toEqual([]);
    expect(own.paid.map((sale) => sale.description)).toEqual(['RLS finanse wpływ nauczyciela B']);
    expect(own.inflowCents).toBe(77000);
  });

  it('shows a student only their own rows, even with the admin scope', async () => {
    await actAs(fx.studentB1);
    const finance = await getTeacherFinance({ profileId: fx.studentB1.id, isAdmin: true });
    expect(finance.due.map((sale) => sale.studentId)).toEqual([fx.studentB1.id]);
    expect(finance.due.map((sale) => sale.description)).not.toContain('RLS finanse po terminie');
  });

  it("shows an admin a student's debt with one teacher, not the sum with another's credit", async () => {
    const entry = (teacher_id: string, delta: number) =>
      seedRow(fx.service, 'lesson_credit_entries', {
        teacher_id,
        student_id: fx.studentA1.id,
        delta,
        reason: 'manual',
      });
    const added = [await entry(fx.teacherA.id, 4), await entry(fx.teacherB.id, -1)];
    try {
      await updateRow(fx.service, 'profiles', fx.teacherA.id, { is_admin: true });
      await actAs(fx.teacherA);
      const all = await getTeacherFinance({ profileId: fx.teacherA.id, isAdmin: true });
      expect(all.students.find((row) => row.studentId === fx.studentA1.id)).toMatchObject({
        balance: -1,
        state: 'negative',
      });
      const own = await getTeacherFinance({ profileId: fx.teacherA.id, isAdmin: false });
      expect(own.students.find((row) => row.studentId === fx.studentA1.id)?.balance).toBe(5);
    } finally {
      await updateRow(fx.service, 'profiles', fx.teacherA.id, { is_admin: false });
      await fx.service.from('lesson_credit_entries').delete().in('id', added);
    }
  });

  // One request returns at most 1000 rows; a full studio writes more entries than that in a year.
  it('adds up the whole ledger, however long it is', async () => {
    const balance = async () => {
      await actAs(fx.teacherB);
      const { students } = await getTeacherFinance({ profileId: fx.teacherB.id, isAdmin: false });
      return students.find((row) => row.studentId === fx.studentB1.id)?.balance ?? 0;
    };
    const before = await balance();
    const entry = {
      teacher_id: fx.teacherB.id,
      student_id: fx.studentB1.id,
      delta: 1,
      reason: 'manual',
    };
    // They go with the fixture's accounts.
    const { error } = await fx.service
      .from('lesson_credit_entries')
      .insert(Array.from({ length: 1005 }, () => entry));
    expect(error).toBeNull();
    expect(await balance()).toBe(before + 1005);
  });

  it('shows another student nothing of the teacher side', async () => {
    await actAs(fx.studentA1);
    const finance = await getTeacherFinance({ profileId: fx.teacherB.id, isAdmin: false });
    expect(finance.hasSales).toBe(false);
  });
});
