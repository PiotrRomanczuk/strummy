import type { Page } from '@playwright/test';
import { test, expect } from '../../fixtures';
import { purgeByToken } from '../../helpers/purge';
import { adminClient } from '../../helpers/seed-ids';

/**
 * The interest form behind the public demo — the conversion step for a teacher
 * arriving from a campaign link who is not ready to create an account.
 *
 * Three things are worth pinning here and nowhere else:
 *   - the page is reachable with NO session (it is the anonymous path),
 *   - `?lang=pl` actually renders Polish, because the promo link carries it and
 *     a silently-English page is the failure this whole route exists to avoid,
 *   - a submitted form reaches the thank-you state rather than a raw error.
 *
 * Submissions use a per-run address so a re-run never trips the hourly
 * per-address cap in `submit_teacher_lead()`.
 */

const RUN = Date.now();
const uniqueEmail = () => `e2e-lead-${RUN}-${Math.random().toString(36).slice(2, 8)}@example.com`;

// The form writes a teacher_leads row per submission; nothing else removes it.
test.afterAll(() => purgeByToken('teacher_leads', 'email', RUN));

test.describe('Teacher interest form', { tag: '@smoke' }, () => {
  test('a signed-out visitor gets the form and the way into the demo', async ({ page }) => {
    await page.goto('/for-teachers');

    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByTestId('lead-name')).toBeVisible();
    await expect(page.getByTestId('lead-email')).toBeVisible();
    await expect(page.getByTestId('lead-submit')).toBeVisible();
    await expect(page.getByTestId('for-teachers-demo-link')).toHaveAttribute(
      'href',
      '/sign-in?demo=true'
    );
  });

  test('?lang=pl renders the Polish copy', async ({ page }) => {
    // Force an English browser so the assertion proves the query parameter
    // did the work, not the Accept-Language fallback.
    await page.context().setExtraHTTPHeaders({ 'accept-language': 'en-US,en;q=0.9' });
    await page.goto('/?lang=pl');
    await page.goto('/for-teachers');

    await expect(page.getByRole('heading', { level: 1, name: /uczę gitary/i })).toBeVisible();
  });

  test('submitting name and email reaches the thank-you state', async ({ page }) => {
    await page.goto('/for-teachers');

    await page.getByTestId('lead-name').fill('Anna Kowalska');
    await page.getByTestId('lead-email').fill(uniqueEmail());
    await page.getByTestId('lead-time').fill('Tuesday after 6 pm');
    await page.getByTestId('lead-more').click();
    await page.getByTestId('lead-pain').fill('E2E run — safe to delete.');
    await page.getByTestId('lead-submit').click();

    await expect(page.getByTestId('lead-success')).toBeVisible({ timeout: 15_000 });
  });

  test('an invalid address does not reach the thank-you state', async ({ page }) => {
    await page.goto('/for-teachers');

    await page.getByTestId('lead-name').fill('Anna Kowalska');
    await page.getByTestId('lead-email').fill('not-an-email');
    await page.getByTestId('lead-submit').click();

    // The refusal first: right after the click there is no thank-you state yet either way.
    await expect(page.getByTestId('lead-email')).toHaveAccessibleDescription(
      'Please enter a valid email address'
    );
    await expect(page.getByTestId('lead-success')).toHaveCount(0);
  });
});

/** `/pokaz` → Polish page → name, e-mail and a time → thank-you. */
async function bookFromShortAddress(page: Page, email: string, formShown?: () => Promise<void>) {
  await page.goto('/pokaz');
  await expect(page.getByTestId('lead-submit')).toBeVisible();
  await formShown?.();
  await page.getByTestId('lead-name').fill('Anna Kowalska');
  await page.getByTestId('lead-email').fill(email);
  await page.getByTestId('lead-time').fill('wtorek po 18');
  await page.getByTestId('lead-submit').click();

  await expect(page.getByRole('heading', { name: 'Dziękuję.' })).toBeVisible({ timeout: 15_000 });
}

/** The address said on the phone, opened on a phone set to English. */
test.describe('Short address for calls', { tag: '@smoke' }, () => {
  test.use({ locale: 'en-US' });

  test('"/pokaz" lands on the Polish page', async ({ page, request }) => {
    // The first paint is what the server sent: one request, nothing to wait for.
    const response = await request.get('/pokaz', {
      headers: { 'accept-language': 'en-US,en;q=0.9' },
    });
    const html = await response.text();
    expect(html).toMatch(/<html[^>]* lang="pl"/);
    expect(html).toMatch(/<h1[^>]*>Uczę gitary/);

    await page.goto('/pokaz');

    await expect(page).toHaveURL(/\/for-teachers\?source=telefon&lang=pl$/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Pokażę Ci w 20 minut');
  });

  test('a called teacher books a showing', async ({ page }) => {
    const email = uniqueEmail();

    await bookFromShortAddress(page, email);

    const { data, error } = await adminClient()
      .from('teacher_leads')
      .select('source, preferred_time')
      .eq('email', email)
      .single();
    expect(error).toBeNull();
    expect(data).toEqual({ source: 'telefon', preferred_time: 'wtorek po 18' });
  });

  test('the same booking fits a 390 px phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const pageWidth = () => page.evaluate(() => document.documentElement.scrollWidth);

    await bookFromShortAddress(page, uniqueEmail(), async () => {
      expect(await pageWidth(), 'with the form on screen').toBeLessThanOrEqual(390);
    });

    expect(await pageWidth(), 'after sending').toBeLessThanOrEqual(390);
  });
});

/**
 * Registration is closed during the invite-only beta. These pin the doors that
 * must stay shut, because removing a form only hides one of them.
 */
test.describe('Self-service registration is closed', { tag: '@smoke' }, () => {
  test('/sign-up sends a visitor to the interest form', async ({ page }) => {
    await page.goto('/sign-up');
    await expect(page).toHaveURL(/\/for-teachers/);
    await expect(page.getByTestId('lead-submit')).toBeVisible({ timeout: 20_000 });
  });

  test('the sign-in page offers no Google button and no account creation', async ({ page }) => {
    await page.goto('/sign-in');
    await page.waitForSelector('[data-testid="signin-email"]', { state: 'visible' });

    await expect(page.getByRole('button', { name: /continue with google/i })).toHaveCount(0);
    await expect(page.locator('a[href="/sign-up"]')).toHaveCount(0);

    // What replaced it: the way a stranger actually gets an account.
    await expect(page.getByTestId('signin-for-teachers')).toHaveAttribute('href', '/for-teachers');

    // The demo stays reachable straight from here.
    await expect(
      page.getByRole('button', { name: /try (the )?demo (account|studio)/i })
    ).toBeVisible();
  });
});
