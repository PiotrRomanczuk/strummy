/**
 * The whole loop against the REAL inFakt sandbox and the dev stack. Opt-in,
 * never in CI: it issues real (test) documents in the sandbox account.
 *
 *   LIVE_INFAKT_SANDBOX_KEY="$(secret strummy-dev-infakt-sandbox-key-api-test)" \
 *     npm run test:rls -- invoice-sandbox
 *
 * Rows on the dev stack are deleted with the fixture; the sandbox documents
 * stay (test data, 2 500 a month allowed) and are named "Strummy RLS <tag>".
 */
import { buildInfaktClient, infaktConfigSchema, INFAKT_SANDBOX_URL } from '@/lib/invoicing';
import { describeIfRls, seedRow, seedTwoTeachers, type TwoTeacherFixture } from '@/lib/testing/rls';

import { dueOnFor } from './billing-dates';
import { syncPurchaseInvoice } from './invoice-sync';
import type { InvoiceDeps } from './invoicing';

const apiKey = process.env.LIVE_INFAKT_SANDBOX_KEY ?? '';
const describeLive = apiKey ? describeIfRls : describe.skip;

const sandboxClient = (paymentMethod: 'cash' | 'transfer') =>
  buildInfaktClient(
    infaktConfigSchema.parse({
      apiKey,
      baseUrl: INFAKT_SANDBOX_URL,
      documentKind: 'vat',
      vatRate: 'zw',
      exemptionReasonId: 1,
      paymentMethod,
    })
  );

describeLive('the inFakt sandbox, end to end', () => {
  let fx: TwoTeacherFixture;
  const tag = Date.now().toString(36);
  const client = () => sandboxClient('cash');
  const deps = (paymentMethod: 'cash' | 'transfer' = 'cash'): InvoiceDeps => ({
    admin: fx.service as InvoiceDeps['admin'],
    invoicing: { status: 'ready', client: sandboxClient(paymentMethod) },
  });
  const row = async (id: string) =>
    (await fx.service.from('package_purchases').select('*').eq('id', id).single()).data as Record<
      string,
      unknown
    >;
  const sale = () =>
    seedRow(fx.service, 'package_purchases', {
      teacher_id: fx.teacherA.id,
      student_id: fx.studentA1.id,
      payer_id: fx.studentA1.id,
      description: `Strummy RLS ${tag}`,
      lesson_count: 4,
      amount_cents: 48000,
      due_on: dueOnFor(new Date(), 7),
      invoice_status: 'pending',
    });

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    const buyer = await client().findOrCreateClient({
      firstName: 'Strummy',
      lastName: `RLS ${tag}`,
      city: 'Testowo',
    });
    if (!buyer.ok) throw new Error(`sandbox client failed: ${buyer.error.message}`);
    const { error } = await fx.service
      .from('billing_customers')
      .insert({ profile_id: fx.studentA1.id, infakt_client_id: String(buyer.value.id) });
    if (error) throw new Error(`seed billing_customers failed: ${error.message}`);
  }, 60_000);
  afterAll(async () => {
    await fx?.cleanup();
  });

  it('issues, sees the payment made in inFakt and credits the lessons once', async () => {
    const id = await sale();
    expect(await syncPurchaseInvoice(deps(), id)).toBe('synced');
    const issued = await row(id);
    expect(issued).toMatchObject({
      invoice_status: 'issued',
      status: 'pending',
      payment_url: null,
    });
    expect(issued.invoice_number).toMatch(/^\d+\/\d{2}\/\d{4}$/);

    // The payer pays: in the sandbox that is "mark as paid" (no quick payments there).
    const marked = await client().markPaid(String(issued.infakt_invoice_id));
    expect(marked.ok).toBe(true);

    expect(await syncPurchaseInvoice(deps(), id)).toBe('synced');
    expect(await syncPurchaseInvoice(deps(), id)).toBe('synced');
    expect(await row(id)).toMatchObject({ status: 'paid', payment_method: 'infakt' });
    const { data: credits } = await fx.service
      .from('lesson_credit_entries')
      .select('delta')
      .eq('purchase_id', id);
    expect(credits).toEqual([{ delta: 4 }]);
  });

  it('reports the missing bank account of a transfer invoice and keeps the sale', async () => {
    const id = await sale();
    expect(await syncPurchaseInvoice(deps('transfer'), id)).toBe('failed');
    const failed = await row(id);
    expect(failed).toMatchObject({
      status: 'pending',
      invoice_status: 'failed',
      infakt_invoice_id: null,
    });
    expect(String(failed.invoice_error)).toMatch(/^no_bank_account: /);
  });
});
