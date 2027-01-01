import { test, expect } from '../../fixtures';
import { purgeByToken } from '../../helpers/purge';
import { adminClient } from '../../helpers/seed-ids';
import { insertRow } from '../../helpers/seed-rows';

/**
 * Leads from the "For teachers" form: the admin marks one as answered and it
 * leaves the "Unhandled" list. Sending the form is `smoke/for-teachers.spec.ts`.
 */
const RUN = Date.now();
const NAME = `Flow Lead ${RUN}`;

test.describe('Teacher leads', { tag: ['@admin', '@permissions'] }, () => {
  // One worker: two would each run beforeAll and could insert the same e-mail.
  test.describe.configure({ mode: 'serial' });
  let leadId = '';

  test.beforeAll(async () => {
    leadId = await insertRow(adminClient(), 'teacher_leads', {
      full_name: NAME,
      email: `e2e.lead.${RUN}@example.test`,
      locale: 'en',
      source: 'e2e',
      status: 'new',
    });
  });

  test.afterAll(() => purgeByToken('teacher_leads', 'email', RUN));

  test('an answered lead leaves the unhandled list', async ({ page, loginAs }) => {
    await loginAs('admin');
    await page.goto('/dashboard/admin/teacher-leads?filter=unhandled');
    await page.waitForLoadState('networkidle');
    await page
      .getByRole('button', { name: `Mark ${NAME} as replied` })
      .filter({ visible: true })
      .click();
    await expect(page.getByText('Marked as replied')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(NAME)).toHaveCount(0, { timeout: 15_000 });
    const { data } = await adminClient()
      .from('teacher_leads')
      .select('status')
      .eq('id', leadId)
      .single();
    expect(data?.status).toBe('contacted');
  });

  test('a teacher does not get to the list', async ({ page, loginAs }) => {
    await loginAs('teacher');
    await page.goto('/dashboard/admin/teacher-leads');
    await expect(page).not.toHaveURL(/teacher-leads/, { timeout: 15_000 });
    await expect(page.getByText(NAME)).toHaveCount(0);
  });
});
