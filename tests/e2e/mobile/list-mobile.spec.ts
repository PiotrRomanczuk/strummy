import type { Page } from '@playwright/test';

import { test, expect } from '../../fixtures';
import { waitForSongsList } from '../../helpers/songs-list';

/**
 * Client-side navigations in this suite take ~2s in isolation and up to ~12s
 * once the whole mobile suite has been hammering the single local Next server
 * — every device project shares it. A fixed 10s budget therefore failed on
 * whichever spec happened to run late, which reads as an app bug and is not:
 * the same tests pass 15/15 when run alone.
 */
const NAV_TIMEOUT = 25_000;

/**
 * Songs list on a phone — the "Strummy — Song List Mobile" design.
 *
 * Below 860px the desktop grid collapses, which is CSS-gated, so only a real
 * viewport can prove that the row keeps its meta line and trailing block
 * instead of dropping to a bare title. A row opens the song page (the
 * slide-in panel was removed 2026-12-16).
 */

const PHONE = { width: 390, height: 844 };

/**
 * EVERY desktop-only cell, not just the first. This assertion used to check
 * `.first()`, which is the header strip — and the header hid correctly while
 * the assignments row's progress and status cells stayed visible behind an
 * inline `display: flex` that outranked the stylesheet. The suite was green
 * while every phone row showed its status pill twice.
 */
const expectEveryDesktopCellHidden = async (page: Page): Promise<void> => {
  const cells = page.locator('.ui-datalist-desktop');
  await expect(cells.first()).toBeAttached({ timeout: 15_000 });
  for (const cell of await cells.all()) {
    await expect(cell).toBeHidden();
  }
};

test.describe(
  'Songs list — mobile',
  { tag: ['@student', '@songs', '@mobile', '@prod-safe'] },
  () => {
    test.beforeEach(async ({ page, loginAs }) => {
      await page.setViewportSize(PHONE);
      await loginAs('student');
    });

    test('a student row keeps the meta line and the pick control, not the staff trail', async ({
      page,
    }) => {
      await page.goto('/dashboard/songs');
      await waitForSongsList(page);

      // Design v2 1b: the "58% / 6 learning" trail is staff data. A student's row
      // carries its "want to learn" control instead, and the level moves into the
      // meta line under the title.
      await expect(page.locator('.ui-datalist-mobile-meta').first()).toBeVisible({
        timeout: 15_000,
      });
      await expect(page.getByTestId('song-row-action').first()).toBeVisible();
      await expect(page.locator('.ui-row-mobile-trail')).toHaveCount(0);
    });

    test('the desktop column headers stay hidden', async ({ page }) => {
      await page.goto('/dashboard/songs');
      await waitForSongsList(page);

      // Column headings label columns that no longer exist at this width.
      await expectEveryDesktopCellHidden(page);
    });

    test('tapping a row opens the song page', async ({ page }) => {
      await page.goto('/dashboard/songs?sort=title');
      await waitForSongsList(page);

      const row = page.locator('.ui-datalist-linkrow a[href^="/dashboard/songs/"]').first();
      await expect(row).toBeVisible({ timeout: 15_000 });
      const href = await row.getAttribute('href');
      expect(href).toMatch(/^\/dashboard\/songs\/[0-9a-f-]{36}$/);
      await row.click();
      await page.waitForURL(`**${href}`, { timeout: NAV_TIMEOUT });
    });
  }
);

// The lessons and assignments lists no longer share this shape: the Claude
// Design phone layouts (2026-10-10) render day-grouped cards that open the
// lesson page, and the assignments board, instead of rows with a bottom sheet.
// Those are layout changes, verified by screenshot in the manual-test report
// (.claude/rules/playwright-testing.md: no E2E for a pure restyle).
