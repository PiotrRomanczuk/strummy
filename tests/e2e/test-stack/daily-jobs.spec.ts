import { test, expect } from '../../fixtures';
import { adminClient } from '../../helpers/seed-ids';

/**
 * @copy — the daily jobs, started once on the anonymised production copy.
 * StrummyTest only.
 *
 * Vercel starts them on production alone, so without this spec the first time a
 * release's jobs meet data of production's shape (years of lessons, students
 * without an address, half-filled rows) is 06:00 UTC on production. What each
 * job does is tested beside it; here none of them may end with an error.
 *
 * Mail goes to the stack's test mailbox. The run's own history is deleted, so
 * the next run on the same day sends again instead of finding today's mails
 * already sent.
 *
 * Runs when E2E_TARGET=test (scripts/test-stack/e2e-env.sh sets it).
 */

interface DispatcherAnswer {
  skipped?: boolean;
  totalDurationMs: number;
  jobs: { name: string; status: string; error?: string }[];
}

/** `maxDuration` of the route: production stops the run after a minute. */
const PRODUCTION_LIMIT_MS = 60_000;

test.describe('@copy the daily jobs on the production copy', () => {
  test.skip(process.env.E2E_TARGET !== 'test', 'StrummyTest only (E2E_TARGET=test)');

  test.afterAll(async () => {
    const since = process.env.E2E_RUN_STARTED_AT; // tests/global-setup.ts
    if (!since) throw new Error('E2E_RUN_STARTED_AT is not set');
    const { error } = await adminClient().from('cron_runs').delete().gte('started_at', since);
    if (error) throw new Error(`the run's history was not deleted: ${error.message}`);
  });

  test('every job ends without an error, within the time production allows', async ({
    request,
  }) => {
    test.setTimeout(180_000);
    expect(process.env.SMTP_HOST, 'mail has to go to the test mailbox').toBeTruthy();

    const response = await request.get('/api/cron/dispatcher', {
      headers: { authorization: `Bearer ${process.env.CRON_SECRET}` },
      timeout: 150_000,
    });
    expect([200, 500], 'the dispatcher answered').toContain(response.status());
    const answer = (await response.json()) as DispatcherAnswer;

    expect(answer.skipped, 'another run was in progress').toBeFalsy();
    expect(answer.jobs.map((job) => job.name)).toEqual(
      expect.arrayContaining(['lesson-reminders', 'billing-invoices', 'process-notification-queue'])
    );
    const failed = answer.jobs.filter((job) => job.status !== 'success');
    expect(failed.map((job) => `${job.name}: ${job.error}`)).toEqual([]);
    expect(answer.totalDurationMs).toBeLessThan(PRODUCTION_LIMIT_MS);
  });
});
