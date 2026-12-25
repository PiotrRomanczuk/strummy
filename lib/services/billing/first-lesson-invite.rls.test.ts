/**
 * A paid first lesson invites the student (OpenProject #2708), on the real
 * database and auth server: who is invited, once, and that a payment is
 * recorded also when the mail cannot go out. Only the auth-event log is faked,
 * and the send itself in the one case about a failure.
 *
 * @see lib/services/billing/first-lesson-invite.ts
 */
import '@/tests/helpers/no-log-persist';

import {
  describeIfRls,
  RLS_EMAIL_DOMAIN,
  seedRow,
  seedTwoTeachers,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';

import { settlePurchase } from './invoice-settle';
import type { InvoiceDeps } from './invoicing';

jest.mock('@/lib/auth/auth-event-logger', () => ({
  ...jest.requireActual('@/lib/auth/auth-event-logger'),
  logInviteSent: jest.fn(),
  logInviteFailed: jest.fn(),
}));

describeIfRls('a paid first lesson invites the student', () => {
  let fx: TwoTeacherFixture;
  let invites: jest.SpyInstance;
  const profileIds: string[] = [];
  const token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const address = (label: string) => `rls-paid-${label}-${token}@${RLS_EMAIL_DOMAIN}`;

  const newStudent = async (label: string, values: Record<string, unknown> = {}) => {
    const id = await seedRow(fx.service, 'profiles', {
      full_name: `RLS paid ${label} ${token}`,
      invite_email: address(label),
      is_shadow: true,
      is_student: true,
      ...values,
    });
    profileIds.push(id);
    return id;
  };
  const sell = (studentId: string, values: Record<string, unknown> = {}) =>
    seedRow(fx.service, 'package_purchases', {
      teacher_id: fx.teacherA.id,
      student_id: studentId,
      payer_id: studentId,
      kind: 'first_lesson',
      description: 'RLS first lesson',
      lesson_count: 1,
      amount_cents: 10000,
      invoice_status: 'skipped',
      ...values,
    });
  const pay = (purchaseId: string, method: 'transfer' | 'infakt' = 'transfer') =>
    settlePurchase(fx.service as InvoiceDeps['admin'], {
      purchaseId,
      method,
      paidAt: new Date().toISOString(),
      actorId: method === 'infakt' ? null : fx.teacherA.id,
    });
  const profile = async (id: string) =>
    (await fx.service.from('profiles').select('is_shadow, user_id, email').eq('id', id).single())
      .data;
  const invited = () => invites.mock.calls.map(([to]) => to);

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    invites = jest.spyOn(Object.getPrototypeOf(fx.service.auth.admin), 'inviteUserByEmail');
  }, 60_000);
  afterEach(() => invites.mockClear());
  afterAll(async () => {
    invites?.mockRestore();
    if (!fx) return;
    await fx.service.from('lesson_credit_entries').delete().eq('teacher_id', fx.teacherA.id);
    await fx.service.from('package_purchases').delete().eq('teacher_id', fx.teacherA.id);
    for (const id of profileIds) {
      const userId = (await profile(id))?.user_id;
      if (userId) await fx.service.auth.admin.deleteUser(userId);
      await fx.service.from('profiles').delete().eq('id', id);
    }
    await fx.cleanup();
  }, 60_000);

  it.each(['transfer', 'infakt'] as const)(
    'paid by %s: one invitation, however often the payment is reported',
    async (method) => {
      const studentId = await newStudent(method);
      const sale = await sell(studentId);
      expect(await pay(sale, method)).toEqual({ purchaseId: sale, studentId });
      await pay(sale, method);

      expect(invited()).toEqual([address(method)]);
      // The invitation claimed the profile: the same row, now with an account.
      expect(await profile(studentId)).toMatchObject({
        is_shadow: false,
        user_id: expect.any(String),
        email: address(method),
      });
    }
  );

  it('sends nothing for a package, a child, a student without an address or with an account', async () => {
    const packageBuyer = await newStudent('package');
    const child = await newStudent('child', { parent_id: fx.studentB1.id });
    const unreachable = await newStudent('none', {
      invite_email: null,
      email: `shadow_${crypto.randomUUID()}@placeholder.com`,
    });
    const sales = [
      await sell(packageBuyer, { kind: 'package', lesson_count: 4 }),
      await sell(child),
      await sell(unreachable),
      await sell(fx.studentA1.id),
    ];
    for (const sale of sales) expect(await pay(sale)).toMatchObject({ purchaseId: sale });
    expect(invited()).toEqual([]);
  });

  it('records the payment also when the mail cannot be sent', async () => {
    const studentId = await newStudent('failed');
    const sale = await sell(studentId);
    invites.mockResolvedValueOnce({ data: { user: null }, error: { message: 'smtp down' } });
    expect(await pay(sale)).toEqual({ purchaseId: sale, studentId });
    const { data } = await fx.service
      .from('package_purchases')
      .select('status')
      .eq('id', sale)
      .single();
    expect(data?.status).toBe('paid');
    expect(await profile(studentId)).toMatchObject({ is_shadow: true, user_id: null });
  });
});
