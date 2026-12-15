import { expect, type Page } from '@playwright/test';
import { isPhoneViewport } from './viewport';

export type DashboardRole = 'admin' | 'teacher' | 'student';

/**
 * Every greeting the teacher/student dashboards can render.
 *
 * `greetingFor()` returns one of five strings by hour — including "Still
 * here"/"Still up" before 05:00 and "Late night" after 22:00. Specs that
 * matched only /good (morning|afternoon|evening)/ therefore passed by day and
 * failed by night; keep the whole set in one place so that cannot recur.
 * @see components/dashboard/teacher/format.ts
 * @see components/dashboard/student/StudentDashboard.tsx
 */
export const DASHBOARD_GREETING = /good (morning|afternoon|evening)|still (here|up)|late night/i;

/**
 * Below `md` neither greeting above is shown: the desktop h1 is
 * `hidden md:block`, and the page heading is DashboardMobileHeader's
 * "Hi, <name>" at every hour.
 * @see components/dashboard/DashboardMobileHeader.tsx
 */
export const DASHBOARD_GREETING_PHONE = /^hi,/i;

/** The greeting heading the dashboard actually renders at this viewport. */
export function dashboardGreeting(page: Page) {
  const greeting = isPhoneViewport(page) ? DASHBOARD_GREETING_PHONE : DASHBOARD_GREETING;
  return page.locator('h1, h2').filter({ hasText: greeting, visible: true }).first();
}

// There is deliberately no `loginAs` here any more.
//
// This module used to export one that forwarded to `tests/helpers/auth.ts`,
// i.e. a full form sign-in on every call, with no session cache. The rest of
// the suite (75+ specs) signs in through the `loginAs` fixture in
// `tests/fixtures/auth.fixture.ts`, which reuses `tests/.auth/<role>.json`
// and only falls back to the form on a cold or expired cache.
//
// The three `dashboard/` specs that used this helper were therefore the only
// ones paying a real sign-in per test — fifteen of them across the directory,
// all eligible to run at once under `fullyParallel`, against one `next start`
// and one dev Supabase. That is what blew the 60s post-submit redirect budget
// on `dashboard/topbar.spec.ts` in the 2026-10-07 nightly, on all three
// attempts, while every fixture-based spec in the same job passed. Two earlier
// rounds had already chased the same failure with a bigger timeout
// (30s → 45s → 60s); the duplicate sign-in path was the cause.
//
// Use the fixture: `async ({ page, loginAs }) => { await loginAs('admin'); }`.
// `tests/helpers/auth.ts` stays for `e2e/auth/role-login.spec.ts`, which
// exercises the sign-in form itself and so must not use a cached session.

/**
 * Opens the navigation so its links are clickable, on any viewport.
 *
 * Below `md` the persistent aside is hidden; the phone bottom bar shows four
 * items and "More" opens a sheet with the rest of the menu and the account
 * footer (design v2, MobileNav). So a spec that clicks a sidebar link without
 * this passes on Desktop Chrome and times out on every phone project. Use it
 * before clicking any nav link.
 */
export async function openNav(page: Page): Promise<void> {
  if (!isPhoneViewport(page)) return;

  const trigger = page.getByTestId('mobile-nav-more');
  const sheet = page.getByTestId('mobile-nav-more-sheet');
  // A click before hydration opens nothing; retry until the sheet shows.
  await expect(async () => {
    if (!(await sheet.isVisible())) await trigger.click();
    await expect(sheet).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
}

/**
 * Asserts that a nav item with the given label is visible somewhere on
 * the page. The Sidebar tags each link with `data-nav-item="<name>"`.
 *
 * On desktop the link is in the persistent aside; on a phone it is in the
 * bottom bar or the "More" sheet, which we open first.
 */
export async function expectNavItemVisible(page: Page, name: string): Promise<void> {
  await openNav(page);
  const item = page.locator(`[data-nav-item="${name}"]`).filter({ visible: true }).first();
  await expect(item).toBeVisible();
}

/**
 * Asserts that no nav item with the given label exists on the page.
 * Opens the phone "More" sheet first on small viewports so we check the full
 * rendered nav, not just the desktop aside.
 */
export async function expectNavItemHidden(page: Page, name: string): Promise<void> {
  await openNav(page);
  const item = page.locator(`[data-nav-item="${name}"]`);
  await expect(item).toHaveCount(0);
}
