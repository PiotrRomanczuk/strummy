import { test, expect } from '../../fixtures';
import { adminClient, getTeacherId, getStudentId } from '../../helpers/seed-ids';
import { isPhoneViewport } from '../../helpers/viewport';
import { waitForSongsList } from '../../helpers/songs-list';

/**
 * Mobile Responsiveness E2E Tests
 *
 * Validates mobile-specific UI behaviors across iPhone and iPad viewports.
 * Run with: npx playwright test --project="iPhone 12"
 *           npx playwright test --project="iPad Pro"
 *
 * These tests verify:
 * - Mobile bottom navigation visibility
 * - Drawer-based mobile menu
 * - Touch target minimum sizes (44px)
 * - Responsive form layouts
 * - Dashboard responsiveness
 * - Safe area handling
 */
test.describe('Mobile Responsiveness @mobile', { tag: '@mobile' }, () => {
  // A lesson on TODAY's spine, at a fixed hour inside the 9a–8p axis the
  // dashboard draws. Seeded rather than assumed: the dev teacher's calendar is
  // usually empty, and "Nothing booked" would make the day-spine test below
  // pass without ever rendering the thing it measures.
  let spineLessonId: string | null = null;

  test.beforeAll(async () => {
    const db = adminClient();
    const [teacherId, studentId] = await Promise.all([getTeacherId(db), getStudentId(db)]);
    const at = new Date();
    at.setHours(14, 0, 0, 0);

    const { data, error } = await db
      .from('lessons')
      .insert({
        teacher_id: teacherId,
        student_id: studentId,
        title: 'E2E Mobile Day Spine Lesson',
        scheduled_at: at.toISOString(),
        status: 'SCHEDULED',
      })
      .select('id')
      .single();
    if (error || !data) throw new Error(`seed day-spine lesson failed: ${error?.message}`);
    spineLessonId = data.id;
  });

  test.afterAll(async () => {
    if (spineLessonId) await adminClient().from('lessons').delete().eq('id', spineLessonId);
  });

  test.beforeEach(async ({ loginAs }) => {
    await loginAs('teacher');
  });

  const dashboardRoles = ['teacher', 'student', 'admin'] as const;

  for (const role of dashboardRoles) {
    test(`dashboard loads and displays stats grid on mobile (${role})`, async ({
      page,
      isMobile,
      loginAs,
    }) => {
      test.skip(!isMobile, 'Mobile-only test');

      // beforeEach already logs in as teacher; only re-login when testing a
      // different role so the teacher case reuses that cached session.
      if (role !== 'teacher') {
        await loginAs(role);
      }

      await page.goto('/dashboard');
      await page.waitForLoadState('networkidle');

      // The old anchor (data-tour="stats-grid") predates the editorial
      // redesign. What matters on mobile: the dashboard renders content…
      await expect(page.locator('main').first()).toBeVisible({ timeout: 15_000 });
      // Desktop and phone compositions both render; the desktop heading is
      // `hidden md:block` on phones, so take the first VISIBLE one.
      await expect(page.locator('main h1, main h2').filter({ visible: true }).first()).toBeVisible({
        timeout: 15_000,
      });

      // …and the page has no horizontal overflow (the historical failure mode:
      // fixed-column grids whose min-content beats the viewport).
      const bodyWidth = await page.evaluate(() => document.body.scrollWidth);
      const viewportWidth = await page.evaluate(() => window.innerWidth);
      expect(bodyWidth).toBeLessThanOrEqual(viewportWidth + 1); // +1 for rounding
    });
  }

  // The dashboard's phone nav is components/dashboard/mobile-nav (design v2):
  // a bottom bar with four items and "More", which opens a sheet with the
  // rest. (The older MobileBottomNav renders only inside NavigationShell,
  // which /dashboard/* does not use.)
  //
  // Guarded on the viewport width, not on Playwright's `isMobile`: the bar
  // is `md:hidden`, and `iPad Pro` is `isMobile: true` at 834px — wide enough
  // that the persistent sidebar is showing and the bottom bar is correctly gone.
  // The tablet coverage for this lives in "iPad shows sidebar or tablet
  // navigation" below.
  test('bottom bar and its More sheet carry the dashboard links on mobile', async ({ page }) => {
    test.skip(!isPhoneViewport(page), 'Below-md layout only — a tablet renders the sidebar');

    await page.goto('/dashboard');
    await page.waitForLoadState('networkidle');

    const bar = page.getByTestId('mobile-nav');
    await expect(bar).toBeVisible({ timeout: 10_000 });
    // Four role items plus "More" (mobile-nav.helpers: getMobileNav).
    await expect(bar.locator('[data-nav-item]')).toHaveCount(4);

    const sheet = page.getByTestId('mobile-nav-more-sheet');
    await expect(async () => {
      if (!(await sheet.isVisible())) await page.getByTestId('mobile-nav-more').click();
      await expect(sheet).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 20_000 });
    await expect(sheet.locator('[data-nav-item]').first()).toBeVisible();
  });

  test('touch targets meet 44px minimum on mobile', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'Mobile-only test');

    await page.goto('/dashboard/songs');
    await waitForSongsList(page);

    // Every visible button needs a 44px target on one axis (40 allows for CSS
    // rounding). This used to console.warn and pass; now it reports them all.
    await expect(page.locator('main').first()).toBeVisible({ timeout: 15_000 });
    const small: string[] = [];
    // App chrome and content only — the Next.js dev-tools badge is dev-only.
    const buttons = page.locator(
      '[data-testid="dashboard-topbar"] button:visible, main button:visible'
    );
    for (const button of await buttons.all()) {
      const box = await button.boundingBox();
      if (!box || box.height >= 40 || box.width >= 40) continue;
      const label =
        (await button.getAttribute('aria-label')) ?? (await button.textContent())?.trim() ?? '';
      small.push(`"${label}" ${Math.round(box.width)}x${Math.round(box.height)}`);
    }
    expect(small, 'buttons below the 44px touch target').toEqual([]);
  });

  test('sign-in form is usable on mobile', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'Mobile-only test');

    // beforeEach logs in; an authenticated /sign-in visit just redirects to
    // the dashboard and the form never appears. Drop the session directly —
    // the UI logout helper needs a mounted topbar, which this test never has.
    await page.context().clearCookies();
    await page.goto('/sign-in');
    await page.waitForSelector('[data-testid="signin-email"]', {
      state: 'visible',
      timeout: 15000,
    });

    // Verify form fields are visible and accessible
    const emailInput = page.locator('[data-testid="signin-email"]');
    const passwordInput = page.locator('[data-testid="signin-password"]');
    const submitButton = page.locator('[data-testid="signin-button"]');

    await expect(emailInput).toBeVisible();
    await expect(passwordInput).toBeVisible();
    await expect(submitButton).toBeVisible();

    // Verify inputs are not clipped by the viewport
    const emailBox = await emailInput.boundingBox();
    const viewportWidth = await page.evaluate(() => window.innerWidth);
    if (emailBox) {
      expect(emailBox.x).toBeGreaterThanOrEqual(0);
      expect(emailBox.x + emailBox.width).toBeLessThanOrEqual(viewportWidth + 1);
    }
  });

  test('songs list renders mobile card view', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'Mobile-only test');

    await page.goto('/dashboard/songs');
    await waitForSongsList(page);

    // On mobile, the table should be hidden and card view should show
    const desktopTable = page.locator('[data-testid="song-table"]');
    const isTableVisible = await desktopTable.isVisible({ timeout: 3000 }).catch(() => false);

    // Table should be hidden on mobile (md:block means hidden below md)
    expect(isTableVisible).toBeFalsy();
  });

  test("today's schedule shows the seeded lesson in the composition for this width", async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'Mobile-only test');

    await page.goto('/dashboard');
    await page.waitForLoadState('networkidle');
    const width = await page.evaluate(() => window.innerWidth);

    if (width < 768) {
      // Phones get TeacherMobileTop; the day spine is `hidden md:block`, so the
      // old spine assertions could only fail here. The lesson is seeded in
      // beforeAll — without it the timeline says "No lessons today".
      await expect(page.getByText(/^Today · \d+ lessons?/)).toBeVisible({ timeout: 15_000 });
      await expect(
        page.locator(`a[href="/dashboard/lessons/${spineLessonId}"]`).filter({ visible: true })
      ).not.toHaveCount(0);
      return;
    }

    // Tablets render the spine. A block's height encodes the lesson's
    // duration, so it cannot grow to fit — content that does not fit spills
    // across the timeline. At 360px the clock line used to wrap to four lines
    // and do exactly that; page-level overflow never caught it.
    const blocks = page.locator('[data-testid^="spine-lesson"]');
    await expect(blocks.first()).toBeVisible({ timeout: 15_000 });

    for (const block of await blocks.all()) {
      const fit = await block.evaluate((el) => ({
        scrollHeight: el.scrollHeight,
        clientHeight: el.clientHeight,
        scrollWidth: el.scrollWidth,
        clientWidth: el.clientWidth,
      }));
      expect(fit.scrollHeight, 'lesson block content overflows its height').toBeLessThanOrEqual(
        fit.clientHeight + 1
      );
      expect(fit.scrollWidth, 'lesson block content overflows its width').toBeLessThanOrEqual(
        fit.clientWidth + 1
      );
    }
  });

  test('no horizontal overflow on key pages', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'Mobile-only test');
    // Three full page loads; under a cold dev compile that exceeds the 30s default.
    test.setTimeout(60_000);

    const pages = ['/dashboard', '/dashboard/songs', '/dashboard/lessons'];

    for (const pagePath of pages) {
      await page.goto(pagePath);
      await page.waitForLoadState('networkidle');

      const hasOverflow = await page.evaluate(() => {
        return document.body.scrollWidth > window.innerWidth + 1;
      });

      if (hasOverflow) {
        console.warn(`Horizontal overflow detected on ${pagePath}`);
      }
      expect(hasOverflow).toBeFalsy();
    }
  });
});

test.describe('Landing Page Mobile @mobile', { tag: '@mobile' }, () => {
  // The landing page (`/`) is public/unauthenticated — no loginAs beforeEach
  // here, unlike the dashboard-focused describe block above.

  test('landing page renders without horizontal overflow on mobile', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'Mobile-only test');

    await page.goto('/');
    await page.waitForLoadState('networkidle');

    // Hero heading and primary CTA are visible without signing in
    const heroHeading = page.getByRole('heading', { level: 1 });
    await expect(heroHeading).toBeVisible();

    // The nav bar's demo button stays visible at every width.
    const primaryCta = page.getByTestId('landing-nav-demo');
    await expect(primaryCta).toBeVisible();

    // Verify page doesn't have horizontal overflow
    const bodyWidth = await page.evaluate(() => document.body.scrollWidth);
    const viewportWidth = await page.evaluate(() => window.innerWidth);
    expect(bodyWidth).toBeLessThanOrEqual(viewportWidth + 1); // +1 for rounding
  });

  test('header collapses non-essential nav on narrow mobile viewports', async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'Mobile-only test');

    await page.goto('/');
    await page.waitForLoadState('networkidle');

    // Up to 860px the section links move into the full-screen menu, "Sign in" stays;
    // branch on the real width so wider isMobile projects (tablets) stay correct.
    const viewportWidth = await page.evaluate(() => window.innerWidth);
    const nav = page.getByTestId('landing-nav');
    const featuresLink = nav.getByRole('link', { name: 'Features' });
    const signInLink = nav.getByRole('link', { name: 'Sign in' });
    const primaryCta = page.getByTestId('landing-nav-demo');

    if (viewportWidth <= 860) {
      await expect(featuresLink).toBeHidden();
      await expect(signInLink).toBeVisible();
      await page.getByTestId('landing-menu-open').click();
      const menu = page.getByRole('dialog');
      await expect(menu.getByRole('link', { name: 'Sign in' })).toBeVisible();
      await page.keyboard.press('Escape');
    } else {
      await expect(featuresLink).toBeVisible();
      await expect(signInLink).toBeVisible();
    }

    // The primary CTA is always visible regardless of viewport
    await expect(primaryCta).toBeVisible();
  });
});

test.describe('iPad Responsiveness @tablet', { tag: '@tablet' }, () => {
  test.beforeEach(async ({ loginAs }) => {
    await loginAs('teacher');
  });

  test('iPad shows sidebar or tablet navigation', async ({ page, isMobile }) => {
    // This test should run on iPad projects (not strictly isMobile)
    await page.goto('/dashboard');
    await page.waitForLoadState('networkidle');

    const viewportWidth = await page.evaluate(() => window.innerWidth);

    // iPad portrait (768px) or landscape (1024px+) should show navigation
    if (viewportWidth >= 768) {
      // Should have either a sidebar or horizontal nav
      const hasSidebar = await page
        .locator('[data-sidebar]')
        .isVisible({ timeout: 5000 })
        .catch(() => false);
      const hasHorizontalNav = await page
        .locator('nav')
        .first()
        .isVisible({ timeout: 5000 })
        .catch(() => false);

      expect(hasSidebar || hasHorizontalNav).toBeTruthy();
    }
  });

  test('dashboard content uses the tablet width on iPad', async ({ page }) => {
    await page.goto('/dashboard');
    await page.waitForLoadState('networkidle');

    // The old `[data-tour="stats-grid"]` anchor no longer exists, so this used
    // to measure <main> by fallback without saying so. Measure it on purpose.
    const main = page.locator('main').first();
    await expect(main).toBeVisible({ timeout: 15_000 });
    const box = await main.boundingBox();
    const viewportWidth = await page.evaluate(() => window.innerWidth);
    expect(box?.width ?? 0).toBeGreaterThan(viewportWidth * 0.4);
  });
});
