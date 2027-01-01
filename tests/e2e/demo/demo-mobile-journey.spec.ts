import { test, expect } from '../../fixtures';
import { purgeByToken } from '../../helpers/purge';
import { openNav } from '../../helpers/dashboard';
import { suppressDemoTour } from '../../helpers/demo-tour';
import { lessonLinks } from '../../helpers/lessons-list';
import { captureStep } from '../../helpers/screenshot';
import { isPhoneViewport } from '../../helpers/viewport';

/**
 * The whole promo journey, on a phone — captured step by step.
 *
 * The first campaign is a Facebook post to Polish guitar teachers, and
 * Facebook traffic is overwhelmingly mobile. The existing mobile suite checks
 * responsiveness with the ordinary role accounts, and the demo suite runs on
 * desktop; nothing walked the actual path from "tapped a link" to "left a
 * contact" on a small screen.
 *
 * Every step writes a screenshot to `screenshots/demo-mobile/<project>/`, in
 * journey order, and attaches it to the HTML report. Assertions catch what you
 * thought to check; the captures are for everything you did not — spacing,
 * truncation, a heading wrapping badly at 360px.
 *
 * Skipped on desktop projects: these assertions are about the phone layout.
 */

const GROUP = 'demo-mobile';

const hasHorizontalOverflow = (page: import('@playwright/test').Page) =>
  page.evaluate(() => document.body.scrollWidth > window.innerWidth + 1);

const RUN = Date.now();

// The interest form writes a teacher_leads row; nothing else removes it.
test.afterAll(() => purgeByToken('teacher_leads', 'email', RUN));

test.describe('Demo journey on a phone', { tag: ['@demo', '@mobile', '@screenshots'] }, () => {
  // `locale`, not extraHTTPHeaders: Chromium writes its own Accept-Language and
  // overrides the extra header, so setting the header looked like it worked and
  // silently served English.
  test.describe('with a Polish phone', () => {
    test.use({ locale: 'pl-PL' });

    test('lands in Polish from the browser alone', async ({ page, isMobile }) => {
      test.skip(!isMobile, 'Phone layout only');

      await page.goto('/');
      await captureStep(page, GROUP, 1, 'landing-top');

      // No cookie, no ?lang= — this is what a teacher tapping the promo link
      // gets. Asserted on the hero CTA, which stays visible at 360px; the nav
      // links collapse on narrow viewports by design.
      await expect(page.getByText(/Otwórz demo pracowni/i).first()).toBeVisible({
        timeout: 20_000,
      });
      expect(await hasHorizontalOverflow(page)).toBeFalsy();

      // Registration is closed: the landing must offer the demo and the form,
      // and nothing that promises an account.
      await expect(page.locator('a[href="/sign-up"]')).toHaveCount(0);
      expect(await page.locator('a[href="/sign-in?demo=true"]').count()).toBeGreaterThan(0);

      // The whole page, so the scroll a visitor actually does is reviewable.
      await captureStep(page, GROUP, 2, 'landing-full', { fullPage: true });
    });

    test('the interest form is in Polish too', async ({ page, isMobile }) => {
      test.skip(!isMobile, 'Phone layout only');

      await page.goto('/for-teachers');
      await captureStep(page, GROUP, 3, 'form-polish', { fullPage: true });

      await expect(page.getByRole('heading', { level: 1, name: /uczę gitary/i })).toBeVisible({
        timeout: 20_000,
      });
      expect(await hasHorizontalOverflow(page)).toBeFalsy();
    });
  });

  // Width, not `isMobile`: this test asserts the below-`md` drawer, and the
  // `iPad Pro` project is `isMobile: true` at 834px — where the persistent
  // sidebar renders and there is no drawer to open. The other tests in this
  // file assert phone *content* rather than the phone chrome, so they keep the
  // broader `isMobile` guard and stay useful on the tablet project.
  test('the demo studio is usable on a phone', async ({ page, loginAs }) => {
    test.skip(!isPhoneViewport(page), 'Phone layout only — a tablet renders the sidebar');
    test.setTimeout(180_000);
    await suppressDemoTour(page);

    await page.goto('/sign-in');
    await captureStep(page, GROUP, 4, 'sign-in');

    await loginAs('demo');

    await page.goto('/dashboard');
    await captureStep(page, GROUP, 5, 'dashboard');
    expect(await hasHorizontalOverflow(page)).toBeFalsy();

    // The "More" sheet holds every page the bottom bar has no room for.
    await openNav(page);
    await expect(page.getByTestId('mobile-nav-more-sheet')).toBeVisible();
    await captureStep(page, GROUP, 6, 'nav-drawer-open');
    await page.keyboard.press('Escape');

    // Each surface is asserted on what it actually shows at 375px, not on one
    // shared pattern: the phone lesson list leads with the lesson title and
    // shortens the student name, so looking for names there fails on a
    // layout that is working exactly as designed.
    await page.goto('/dashboard/lessons');
    await captureStep(page, GROUP, 7, 'lessons', { fullPage: true });
    await expect(lessonLinks(page).first()).toBeVisible({ timeout: 20_000 });
    expect(await hasHorizontalOverflow(page)).toBeFalsy();

    await page.goto('/dashboard/users');
    await captureStep(page, GROUP, 8, 'students', { fullPage: true });
    await expect(page.getByText(/Zofia|Jakub|Maja|Piotr/).first()).toBeVisible({ timeout: 20_000 });
    expect(await hasHorizontalOverflow(page)).toBeFalsy();

    await page.goto('/dashboard/assignments');
    await captureStep(page, GROUP, 9, 'assignments', { fullPage: true });
    await expect(
      page.getByText(/Wonderwall|Blackbird|Hotel California|pentatonik/i).first()
    ).toBeVisible({ timeout: 20_000 });
    expect(await hasHorizontalOverflow(page)).toBeFalsy();

    await page.goto('/dashboard/songs');
    await captureStep(page, GROUP, 10, 'songs', { fullPage: true });
    expect(await hasHorizontalOverflow(page)).toBeFalsy();
  });

  test('the interest form is fillable and submittable on a phone', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'Phone layout only');
    test.setTimeout(180_000);

    await page.goto('/for-teachers');
    await captureStep(page, GROUP, 11, 'form-empty', { fullPage: true });
    expect(await hasHorizontalOverflow(page)).toBeFalsy();

    // Tap targets: a form that cannot be hit with a thumb converts nobody.
    for (const id of ['lead-name', 'lead-email', 'lead-time', 'lead-more', 'lead-submit']) {
      const box = await page.getByTestId(id).boundingBox();
      expect(box, `${id} has no box`).not.toBeNull();
      expect(box!.height, `${id} is under the 44px touch target`).toBeGreaterThanOrEqual(44);
    }

    const email = `e2e-mobile-${RUN}-${Math.random().toString(36).slice(2, 8)}@example.com`;
    await page.getByTestId('lead-name').fill('Anna Testowa');
    await page.getByTestId('lead-email').fill(email);
    await page.getByTestId('lead-more').click();
    await page.getByTestId('lead-pain').fill('Zgłoszenie z testu mobilnego — do usunięcia.');
    await captureStep(page, GROUP, 12, 'form-filled', { fullPage: true });

    await page.getByTestId('lead-submit').click();

    await expect(page.getByTestId('lead-success')).toBeVisible({ timeout: 20_000 });
    await captureStep(page, GROUP, 13, 'form-thank-you');
  });
});
