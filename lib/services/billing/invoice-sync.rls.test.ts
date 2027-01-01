/**
 * The inFakt sync against the real dev stack. inFakt itself is a fake fetch
 * answering with the shapes recorded in the sandbox (external service: the
 * only thing faked); every row is read back with the service role.
 *
 * @see lib/services/billing/invoice-sync.ts
 */
import { buildInfaktClient, infaktConfigSchema, INFAKT_SANDBOX_URL } from '@/lib/invoicing';
import {
  createFakeFetch,
  documentFixture,
  errorFixtures,
  type FakeReply,
} from '@/lib/invoicing/infakt-fixtures';
import {
  createRlsUser,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';

import { syncPurchaseInvoice, syncWaitingPurchases } from './invoice-sync';
import type { InvoiceDeps } from './invoicing';

const config = infaktConfigSchema.parse({
  apiKey: 'fake-key-not-real',
  baseUrl: INFAKT_SANDBOX_URL,
  documentKind: 'vat',
  vatRate: 'zw',
  exemptionReasonId: 1,
});
const PAY_LINK = { payment_link: 'https://pay.example.test/strummy' };
// infakt_client_id and infakt_invoice_id are unique across the shared stack.
const uniqueInfaktId = () => 600_000 + Math.floor(Math.random() * 399_999);

describeIfRls('syncPurchaseInvoice on the real database', () => {
  let fx: TwoTeacherFixture;
  const infaktClientId = uniqueInfaktId();
  const firstDocId = 700_000_000 + Math.floor(Math.random() * 9_999_999);
  const doc = (id: number, extra: Record<string, unknown> = {}) => ({
    ...documentFixture,
    id,
    number: `${id}/RLS`,
    ...extra,
  });
  const extraUsers: string[] = [];

  const fakeInfakt = (replies: Array<FakeReply | Error>) => {
    const fake = createFakeFetch(replies);
    const client = buildInfaktClient(config, { fetch: fake.fetch });
    const deps: InvoiceDeps = {
      admin: fx.service as InvoiceDeps['admin'],
      invoicing: { status: 'ready', client },
    };
    return { deps, calls: fake.calls };
  };
  const purchaseRow = async (id: string) => {
    const { data } = await fx.service.from('package_purchases').select('*').eq('id', id).single();
    return data as Record<string, unknown>;
  };
  const seedPurchase = (payerId: string, values: Record<string, unknown> = {}) =>
    seedRow(fx.service, 'package_purchases', {
      teacher_id: fx.teacherA.id,
      student_id: payerId,
      payer_id: payerId,
      description: 'RLS karnet 4',
      lesson_count: 4,
      amount_cents: 48000,
      due_on: '2026-12-12',
      invoice_status: 'pending',
      ...values,
    });

  /** An adult who pays for their own lessons. */
  const payerOf = (id: string) => ({ payerId: id, studentId: id });

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    const { error } = await fx.service
      .from('billing_customers')
      .insert({ profile_id: fx.studentA1.id, infakt_client_id: String(infaktClientId) });
    if (error) throw new Error(`seed billing_customers failed: ${error.message}`);
  }, 60_000);

  afterAll(async () => {
    // Billing rows cascade from the deleted profiles.
    for (const userId of extraUsers) await fx.service.auth.admin.deleteUser(userId);
    await fx?.cleanup();
  });

  it('issues the document with the sale’s due date and stores number and pay link', async () => {
    const id = await seedPurchase(fx.studentA1.id);
    const { deps, calls } = fakeInfakt([
      { status: 201, body: doc(firstDocId) },
      { status: 201, body: PAY_LINK },
    ]);

    expect(await syncPurchaseInvoice(deps, id)).toBe('synced');
    expect(await purchaseRow(id)).toMatchObject({
      status: 'pending',
      invoice_status: 'issued',
      infakt_invoice_id: String(firstDocId),
      invoice_number: `${firstDocId}/RLS`,
      payment_url: PAY_LINK.payment_link,
      invoice_error: null,
    });
    expect(calls[0].body).toMatchObject({
      invoice: {
        client_id: infaktClientId,
        payment_date: '2026-12-12',
        services: [{ name: 'RLS karnet 4', gross_price: 48000, tax_symbol: 'zw' }],
      },
    });

    // A second run only reads the document (still unpaid): no second invoice, no second link.
    const again = fakeInfakt([{ status: 200, body: doc(firstDocId) }]);
    expect(await syncPurchaseInvoice(again.deps, id)).toBe('synced');
    expect(again.calls.map((call) => call.method)).toEqual(['GET']);
  });

  it('waits for the buyer without calling inFakt, and releases the sale as failed', async () => {
    const id = await seedPurchase(fx.studentB1.id, { teacher_id: fx.teacherB.id });
    const first = fakeInfakt([]);
    expect(await syncPurchaseInvoice(first.deps, id)).toBe('failed');
    expect(first.calls).toHaveLength(0);
    expect(await purchaseRow(id)).toMatchObject({
      status: 'pending',
      amount_cents: 48000,
      invoice_status: 'failed',
      infakt_invoice_id: null,
    });
    expect(String((await purchaseRow(id)).invoice_error)).toMatch(/^missing_buyer: /);
  });

  it('keeps the sale on a 422 and issues it on retry', async () => {
    const id = await seedPurchase(fx.studentA1.id);
    const refused = fakeInfakt([{ status: 422, body: errorFixtures.noBankAccount }]);
    expect(await syncPurchaseInvoice(refused.deps, id)).toBe('failed');
    expect(await purchaseRow(id)).toMatchObject({
      status: 'pending',
      amount_cents: 48000,
      invoice_status: 'failed',
      infakt_invoice_id: null,
    });
    expect(String((await purchaseRow(id)).invoice_error)).toMatch(/^no_bank_account: /);

    const retry = fakeInfakt([
      { status: 201, body: doc(firstDocId + 1) },
      { status: 422, body: errorFixtures.invalidResource }, // no quick payments yet
    ]);
    expect(await syncPurchaseInvoice(retry.deps, id)).toBe('synced');
    expect(await purchaseRow(id)).toMatchObject({
      invoice_status: 'issued',
      infakt_invoice_id: String(firstDocId + 1),
      invoice_number: `${firstDocId + 1}/RLS`,
      payment_url: null,
      invoice_error: null,
    });

    // The next sync reads the document and asks for the link, never for a second invoice.
    const later = fakeInfakt([
      { status: 200, body: doc(firstDocId + 1) },
      { status: 201, body: PAY_LINK },
    ]);
    await syncPurchaseInvoice(later.deps, id);
    expect(later.calls.map((call) => call.url)).toEqual([
      `${INFAKT_SANDBOX_URL}/invoices/${firstDocId + 1}.json`,
      `${INFAKT_SANDBOX_URL}/invoices/${firstDocId + 1}/quick_payments.json`,
    ]);
    expect(await purchaseRow(id)).toMatchObject({ payment_url: PAY_LINK.payment_link });
  });

  it('leaves sales made without inFakt alone', async () => {
    const id = await seedPurchase(fx.studentA1.id, { invoice_status: 'skipped' });
    const { deps, calls } = fakeInfakt([]);
    expect(await syncPurchaseInvoice(deps, id)).toBe('idle');
    expect(calls).toHaveLength(0);
    const skipped: InvoiceDeps = { admin: deps.admin, invoicing: { status: 'skipped' } };
    const pending = await seedPurchase(fx.studentA1.id);
    expect(await syncPurchaseInvoice(skipped, pending)).toBe('idle');
    expect(await purchaseRow(pending)).toMatchObject({ invoice_status: 'pending' });
  });

  it('clears an old failure once the sale’s document needs nothing more', async () => {
    const docId = uniqueInfaktId();
    const id = await seedPurchase(fx.studentA1.id, {
      invoice_status: 'failed',
      invoice_error: 'network: Could not reach inFakt.',
      infakt_invoice_id: String(docId),
      invoice_number: `${docId}/RLS`,
      payment_url: PAY_LINK.payment_link,
    });
    // Still unpaid in inFakt and the link exists: only the read.
    const { deps, calls } = fakeInfakt([{ status: 200, body: doc(docId) }]);
    expect(await syncPurchaseInvoice(deps, id)).toBe('synced');
    expect(calls.map((call) => call.method)).toEqual(['GET']);
    expect(await purchaseRow(id)).toMatchObject({ invoice_status: 'issued', invoice_error: null });
  });

  it('issues the sales that waited for the buyer, only the given teacher’s', async () => {
    const payer = await createRlsUser(fx.service, 'student', 'sync-waiting');
    extraUsers.push(payer.userId);
    const { error } = await fx.service
      .from('billing_customers')
      .insert({ profile_id: payer.id, infakt_client_id: String(uniqueInfaktId()) });
    if (error) throw new Error(`seed billing_customers failed: ${error.message}`);
    const waiting = await seedPurchase(payer.id, {
      invoice_status: 'failed',
      invoice_error: 'missing_buyer: no inFakt client',
    });
    const cancelled = await seedPurchase(payer.id, { status: 'cancelled' });
    const otherTeacher = await seedPurchase(payer.id, { teacher_id: fx.teacherB.id });
    const issue = () => {
      const docId = uniqueInfaktId();
      return {
        docId,
        run: fakeInfakt([
          { status: 201, body: doc(docId) },
          { status: 201, body: PAY_LINK },
        ]),
      };
    };

    const teacherA = issue();
    await syncWaitingPurchases(teacherA.run.deps, payerOf(payer.id), fx.teacherA.id);
    expect(teacherA.run.calls.map((call) => call.method)).toEqual(['POST', 'POST']);
    expect(await purchaseRow(waiting)).toMatchObject({
      invoice_status: 'issued',
      infakt_invoice_id: String(teacherA.docId),
      invoice_error: null,
    });
    expect(await purchaseRow(otherTeacher)).toMatchObject({ infakt_invoice_id: null });
    expect(await purchaseRow(cancelled)).toMatchObject({ infakt_invoice_id: null });

    // An admin saves the buyer for every teacher: the other teacher's sale goes out too.
    const admin = issue();
    await syncWaitingPurchases(admin.run.deps, payerOf(payer.id), null);
    expect(admin.run.calls).toHaveLength(2);
    expect(await purchaseRow(otherTeacher)).toMatchObject({
      invoice_status: 'issued',
      infakt_invoice_id: String(admin.docId),
    });
    expect(await purchaseRow(cancelled)).toMatchObject({ infakt_invoice_id: null });
  });

  describe('a sale made before the parent was linked', () => {
    let child: Awaited<ReturnType<typeof createRlsUser>>;
    let parent: Awaited<ReturnType<typeof createRlsUser>>;
    const parentClientId = uniqueInfaktId();

    beforeAll(async () => {
      const tag = Date.now().toString(36);
      child = await createRlsUser(fx.service, 'student', `sync-child-${tag}`);
      parent = await createRlsUser(fx.service, 'student', `sync-parent-${tag}`, {
        is_student: false,
        is_parent: true,
      });
      extraUsers.push(child.userId, parent.userId);
      // The parent's details are known already, from a brother or sister.
      const { error } = await fx.service
        .from('billing_customers')
        .insert({ profile_id: parent.id, infakt_client_id: String(parentClientId) });
      if (error) throw new Error(`seed billing_customers failed: ${error.message}`);
    }, 60_000);

    it('is made out to the parent by the next sync, whatever starts it', async () => {
      const id = await seedPurchase(child.id);
      expect(await syncPurchaseInvoice(fakeInfakt([]).deps, id)).toBe('failed');
      expect(String((await purchaseRow(id)).invoice_error)).toMatch(/^missing_buyer: /);

      await updateRow(fx.service, 'profiles', child.id, { parent_id: parent.id });
      const docId = uniqueInfaktId();
      const { deps, calls } = fakeInfakt([
        { status: 201, body: doc(docId) },
        { status: 201, body: PAY_LINK },
      ]);
      expect(await syncPurchaseInvoice(deps, id)).toBe('synced');
      expect(calls[0].body).toMatchObject({ invoice: { client_id: parentClientId } });
      expect(await purchaseRow(id)).toMatchObject({
        payer_id: parent.id,
        invoice_status: 'issued',
      });
    });

    it('keeps its payer once it has a document, or while another run holds it', async () => {
      const docId = uniqueInfaktId();
      const issued = await seedPurchase(child.id, {
        invoice_status: 'issued',
        infakt_invoice_id: String(docId),
        payment_url: PAY_LINK.payment_link,
      });
      const read = fakeInfakt([{ status: 200, body: doc(docId) }]);
      expect(await syncPurchaseInvoice(read.deps, issued)).toBe('synced');
      expect(await purchaseRow(issued)).toMatchObject({ payer_id: child.id });

      const held = await seedPurchase(child.id, { invoice_status: 'issuing' });
      const { deps, calls } = fakeInfakt([]);
      expect(await syncPurchaseInvoice(deps, held)).toBe('busy');
      expect(calls).toHaveLength(0);
      expect(await purchaseRow(held)).toMatchObject({ payer_id: child.id });
    });
  });

  it('records an incomplete configuration on a sale with no document', async () => {
    const id = await seedPurchase(fx.studentA1.id);
    const invalid: InvoiceDeps = {
      admin: fx.service as InvoiceDeps['admin'],
      invoicing: { status: 'invalid', issues: ['vatRate: Required'] },
    };
    expect(await syncPurchaseInvoice(invalid, id)).toBe('failed');
    expect(await purchaseRow(id)).toMatchObject({
      invoice_status: 'failed',
      invoice_error: 'config: vatRate: Required',
    });
  });
});
