/**
 * "Ponów" and "Dane do faktury" under real sessions on the dev stack. The
 * suite runs with no INFAKT_* (jest.setup-env drops them), so most cases check
 * the access rules and the no-inFakt path. The last one sets INFAKT_* to the
 * sandbox and answers requests to it with a fake inFakt (the external service:
 * the only thing faked); the database is real. The sync's own cases are in
 * lib/services/billing/invoice-sync.rls.test.ts.
 *
 * @see app/actions/billing-invoices.ts
 */
import { INFAKT_SANDBOX_URL } from '@/lib/invoicing';
import { createFakeFetch, documentFixture } from '@/lib/invoicing/infakt-fixtures';
import {
  actAs,
  createRlsUser,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { retryPurchaseInvoice, saveBillingCustomer } from './billing-invoices';

describeIfRls('billing invoice actions on the real database', () => {
  let fx: TwoTeacherFixture;
  let purchaseId: string;

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    // Fixture users are demo accounts by default, which the test-account guard blocks.
    for (const user of [fx.teacherA, fx.teacherB]) {
      // Only an admin runs billing; the actions stay pinned to their own rows.
      await updateRow(fx.service, 'profiles', user.id, { is_development: false, is_admin: true });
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

  it('refuses a teacher who is not an admin, then refuses without inFakt', async () => {
    const details = { firstName: 'Jan', lastName: 'Testowy', city: 'Miastowo' };
    const refused = { error: 'Only an admin can manage billing' };
    try {
      await updateRow(fx.service, 'profiles', fx.teacherA.id, { is_admin: false });
      await actAs(fx.teacherA);
      expect(await saveBillingCustomer({ studentId: fx.studentA1.id, ...details })).toEqual(
        refused
      );
      expect(await retryPurchaseInvoice({ purchaseId })).toEqual(refused);
    } finally {
      await updateRow(fx.service, 'profiles', fx.teacherA.id, { is_admin: true });
    }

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

  it('refuses incomplete input and a student who does not exist', async () => {
    const details = { firstName: 'Jan', lastName: 'Testowy', city: 'Miastowo' };
    await actAs(fx.teacherA);
    const invalid = { error: 'Invalid request' };
    expect(await retryPurchaseInvoice({ purchaseId: 'not-an-id' })).toEqual(invalid);
    expect(
      await saveBillingCustomer({ studentId: fx.studentA1.id, ...details, city: ' ' })
    ).toEqual(invalid);
    // A teacher's profile is not a student.
    expect(await saveBillingCustomer({ studentId: fx.teacherB.id, ...details })).toEqual({
      error: 'Student not found',
    });
  });

  describe('with inFakt configured', () => {
    const realFetch = global.fetch;
    // infakt_client_id and infakt_invoice_id are unique across the shared stack.
    const clientId = 600_000 + Math.floor(Math.random() * 399_999);
    const docId = clientId + 1;

    beforeEach(() => {
      Object.assign(process.env, {
        INFAKT_API_KEY: 'fake-key-not-real',
        INFAKT_API_URL: INFAKT_SANDBOX_URL,
        INFAKT_DOCUMENT_KIND: 'vat',
        INFAKT_VAT_RATE: 'zw',
        INFAKT_VAT_EXEMPTION_REASON_ID: '1',
      });
    });

    afterEach(() => {
      for (const key of Object.keys(process.env)) {
        if (key.startsWith('INFAKT_')) delete process.env[key];
      }
      jest.restoreAllMocks();
    });

    /** Requests to the inFakt sandbox go to the fake; Supabase keeps the real fetch. */
    const routeInfakt = (fake: ReturnType<typeof createFakeFetch>['fetch']) =>
      jest.spyOn(global, 'fetch').mockImplementation(((
        input: RequestInfo | URL,
        init?: RequestInit
      ) => {
        const url = input instanceof Request ? input.url : String(input);
        if (!url.startsWith(INFAKT_SANDBOX_URL)) return realFetch(input, init);
        return fake(url, init as Parameters<typeof fake>[1]);
      }) as typeof fetch);

    it('saves the buyer in inFakt and issues the sale that waited for it', async () => {
      const infakt = createFakeFetch([
        { status: 200, body: { entities: [] } },
        { status: 201, body: { id: clientId } },
        { status: 201, body: { ...documentFixture, id: docId, number: '7/11/2026' } },
        { status: 201, body: { payment_link: 'https://pay.example.test/strummy' } },
      ]);
      routeInfakt(infakt.fetch);
      await actAs(fx.teacherA);

      expect(
        await saveBillingCustomer({
          studentId: fx.studentA1.id,
          firstName: 'Jan',
          lastName: 'Testowy',
          city: 'Miastowo',
        })
      ).toEqual({ ok: true });
      expect(infakt.calls.map((call) => `${call.method} ${call.url.split('?')[0]}`)).toEqual([
        `GET ${INFAKT_SANDBOX_URL}/clients.json`,
        `POST ${INFAKT_SANDBOX_URL}/clients.json`,
        `POST ${INFAKT_SANDBOX_URL}/invoices.json`,
        `POST ${INFAKT_SANDBOX_URL}/invoices/${docId}/quick_payments.json`,
      ]);
      const { data: customer } = await fx.service
        .from('billing_customers')
        .select('infakt_client_id')
        .eq('profile_id', fx.studentA1.id)
        .single();
      expect(customer).toEqual({ infakt_client_id: String(clientId) });
      const { data: sale } = await fx.service
        .from('package_purchases')
        .select(
          'status, invoice_status, infakt_invoice_id, invoice_number, payment_url, invoice_error'
        )
        .eq('id', purchaseId)
        .single();
      expect(sale).toEqual({
        status: 'pending',
        invoice_status: 'issued',
        infakt_invoice_id: String(docId),
        invoice_number: '7/11/2026',
        payment_url: 'https://pay.example.test/strummy',
        invoice_error: null,
      });
    });

    it('refuses an inFakt client that already belongs to someone else', async () => {
      const taken = clientId + 4;
      await fx.service
        .from('billing_customers')
        .insert({ profile_id: fx.teacherB.id, infakt_client_id: String(taken) })
        .throwOnError();
      const infakt = createFakeFetch([{ status: 200, body: { entities: [{ id: taken }] } }]);
      routeInfakt(infakt.fetch);
      await actAs(fx.teacherA);

      expect(
        await saveBillingCustomer({
          studentId: fx.studentB1.id,
          firstName: 'Ola',
          lastName: 'Testowa',
          city: 'Miastowo',
        })
      ).toEqual({ error: 'inFakt client already linked' });
      const { data } = await fx.service
        .from('billing_customers')
        .select('profile_id')
        .eq('profile_id', fx.studentB1.id);
      expect(data).toEqual([]);
    });

    it("makes a child's invoices out to the linked parent, waiting sales included", async () => {
      const parentClientId = clientId + 2;
      const infakt = createFakeFetch([
        { status: 200, body: { entities: [{ id: parentClientId }] } },
        { status: 201, body: { ...documentFixture, id: docId + 2, number: '8/11/2026' } },
        { status: 201, body: { payment_link: 'https://pay.example.test/parent' } },
      ]);
      routeInfakt(infakt.fetch);
      const parent = await createRlsUser(fx.service, 'student', `billing-payer-${clientId}`, {
        is_student: false,
        is_parent: true,
        is_development: false,
      });
      try {
        // Sold before the parent was linked, so it still names the student as the payer.
        const waiting = await seedRow(fx.service, 'package_purchases', {
          teacher_id: fx.teacherA.id,
          student_id: fx.studentA1.id,
          payer_id: fx.studentA1.id,
          description: 'RLS karnet 8',
          lesson_count: 8,
          amount_cents: 90000,
          invoice_status: 'pending',
        });
        await updateRow(fx.service, 'profiles', fx.studentA1.id, { parent_id: parent.id });
        await actAs(fx.teacherA);

        expect(
          await saveBillingCustomer({
            studentId: fx.studentA1.id,
            firstName: 'Ewa',
            lastName: 'Testowa',
            city: 'Miastowo',
          })
        ).toEqual({ ok: true });
        expect(infakt.calls[0].url).toContain(encodeURIComponent(parent.email));
        const { data: customer } = await fx.service
          .from('billing_customers')
          .select('infakt_client_id')
          .eq('profile_id', parent.id)
          .single();
        expect(customer).toEqual({ infakt_client_id: String(parentClientId) });
        const { data: sale } = await fx.service
          .from('package_purchases')
          .select('payer_id, invoice_status, invoice_number')
          .eq('id', waiting)
          .single();
        expect(sale).toEqual({
          payer_id: parent.id,
          invoice_status: 'issued',
          invoice_number: '8/11/2026',
        });
      } finally {
        await updateRow(fx.service, 'profiles', fx.studentA1.id, { parent_id: null });
        await fx.service.auth.admin.deleteUser(parent.userId);
      }
    });
  });
});
