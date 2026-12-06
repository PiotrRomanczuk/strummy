/**
 * "Ponów" and "Dane do faktury" under real sessions on the dev stack. The
 * suite runs with no INFAKT_* (jest.setup-env drops them), so these check the
 * access rules and the no-inFakt path; the sync itself is covered with a fake
 * inFakt in lib/services/billing/invoice-sync.rls.test.ts.
 *
 * @see app/actions/billing-invoices.ts
 */
import {
  actAs,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { retryPurchaseInvoice, saveBillingCustomer } from '../billing-invoices';

describeIfRls('billing invoice actions on the real database', () => {
  let fx: TwoTeacherFixture;
  let purchaseId: string;

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    // Fixture users are demo accounts by default, which the test-account guard blocks.
    for (const user of [fx.teacherA, fx.teacherB]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
    purchaseId = await seedRow(fx.service, 'package_purchases', {
      teacher_id: fx.teacherA.id,
      student_id: fx.studentA1.id,
      payer_id: fx.studentA1.id,
      description: 'RLS karnet 4',
      lesson_count: 4,
      amount_cents: 48000,
      invoice_status: 'failed',
      invoice_error: 'network: Could not reach inFakt.',
    });
  }, 60_000);

  afterAll(async () => {
    await fx?.cleanup();
  });

  it("does not let a teacher retry another teacher's sale", async () => {
    await actAs(fx.teacherB);
    expect(await retryPurchaseInvoice({ purchaseId })).toEqual({ error: 'Purchase not found' });
  });

  it('retries its own sale and leaves it untouched without inFakt here', async () => {
    await actAs(fx.teacherA);
    expect(await retryPurchaseInvoice({ purchaseId })).toEqual({ purchaseId });
    const { data } = await fx.service
      .from('package_purchases')
      .select('status, invoice_status, invoice_error')
      .eq('id', purchaseId)
      .single();
    expect(data).toEqual({
      status: 'pending',
      invoice_status: 'failed',
      invoice_error: 'network: Could not reach inFakt.',
    });
  });

  it("refuses another teacher's student, then refuses without inFakt", async () => {
    const details = { firstName: 'Jan', lastName: 'Testowy', city: 'Miastowo' };
    await actAs(fx.teacherB);
    expect(await saveBillingCustomer({ studentId: fx.studentA1.id, ...details })).toEqual({
      error: 'Student not found',
    });

    await actAs(fx.teacherA);
    expect(await saveBillingCustomer({ studentId: fx.studentA1.id, ...details })).toEqual({
      error: 'inFakt is not configured',
    });
    const { data } = await fx.service
      .from('billing_customers')
      .select('profile_id')
      .eq('profile_id', fx.studentA1.id);
    expect(data).toEqual([]);
  });
});
