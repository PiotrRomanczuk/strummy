import { test, expect } from '../../fixtures';

/** Pages anybody can open from a footer or an e-mail, signed in or not. */
test.describe('Public information pages', { tag: ['@public'] }, () => {
  test('the privacy policy and the beta notice lead to each other', async ({ page }) => {
    await page.goto('/privacy');
    await expect(page.getByRole('heading', { level: 1, name: 'Polityka prywatności' })).toBeVisible(
      { timeout: 15_000 }
    );
    await page.locator('footer').getByRole('link', { name: 'Informacja o becie →' }).click();
    await expect(page).toHaveURL(/\/beta/, { timeout: 15_000 });
    await expect(page.getByRole('heading', { level: 1, name: 'Beta notice' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'What is stored' })).toBeVisible();
  });

  test('a forged unsubscribe link changes nothing and says so', async ({ page, request }) => {
    const forged = ['bm90LWEtc2lnbmF0dXJl', 'dXNlcg', 'bGVzc29uX3JlY2Fw', 'MQ'].join('~');
    const refused = await request.post(
      `/api/notifications/unsubscribe?token=${encodeURIComponent(forged)}`
    );
    expect(refused.status()).toBe(401);

    await page.goto(`/unsubscribe?token=${encodeURIComponent(forged)}`);
    await expect(page.getByText('Could not unsubscribe')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('button', { name: 'Switch off this kind' })).toHaveCount(0);
  });
});
