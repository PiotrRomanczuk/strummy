import { test, expect } from '../../fixtures';

/**
 * The headers of the public pages on the narrowest phone, in both languages:
 * sign-in is in the bar and nothing reaches past the screen. No sign-in here.
 */
const PAGES = ['/', '/fretboard'];
const SIGN_IN = { en: 'Sign in', pl: 'Zaloguj się' };

test.describe('Public headers at 320px', { tag: ['@public', '@mobile'] }, () => {
  test.use({ viewport: { width: 320, height: 640 } });

  for (const [lang, label] of Object.entries(SIGN_IN)) {
    for (const path of PAGES) {
      test(`${path} (${lang}) shows sign-in and fits`, async ({ page, context, baseURL }) => {
        await context.addCookies([{ name: 'NEXT_LOCALE', value: lang, url: baseURL! }]);
        await page.goto(path);

        const header = page.locator('header').first();
        const signIn = header.getByRole('link', { name: label });
        await expect(signIn).toBeVisible();
        await expect(signIn).toHaveAttribute('href', '/sign-in');

        // Every control of the bar ends inside the screen.
        for (const control of await header.locator('a:visible, button:visible').all()) {
          const box = await control.boundingBox();
          expect(box!.x + box!.width).toBeLessThanOrEqual(320);
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
          320
        );
      });
    }
  }
});
