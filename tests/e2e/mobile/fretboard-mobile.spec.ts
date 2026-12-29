import { test, expect } from '../../fixtures';
import {
  cell,
  CHORDS_OVERFLOW,
  closeFretboardSettings,
  openFretboard,
  openFretboardSettings,
  HIGH_E,
} from '../../helpers/fretboard';
import { isNarrowPhone, isStackedLayout } from '../../helpers/viewport';

/**
 * Fretboard Explorer — the stacked layout (phones and small tablets).
 *
 * Below 860px the rails collapse into one column with the neck first; the
 * neck keeps its intrinsic width and scrolls sideways rather than shrinking
 * the notes to nothing.
 *
 * Below 768px the settings (mode, scale/chord, CAGED, display, style, sound)
 * move into a bottom sheet opened from the title bar ("Settings") and closed
 * with "Done"; the main view keeps the neck, the notes row, the key grid and
 * Play, with the info cards beneath.
 *
 * Run with: npx playwright test --project="iPhone 12" tests/e2e/mobile/fretboard-mobile.spec.ts
 *
 * Guarded on the width the layout keys off (see tests/helpers/viewport.ts),
 * never on Playwright's `isMobile` — that is true for tablets too.
 */

test.describe('Fretboard Explorer — stacked layout', { tag: ['@mobile', '@fretboard'] }, () => {
  test.describe.configure({ mode: 'serial' });

  test.beforeEach(async ({ loginAs, page }) => {
    test.setTimeout(90_000);
    test.skip(!isStackedLayout(page), 'Stacked-layout-only test');
    await loginAs('student');
    await openFretboard(page);
  });

  test('below 768px the settings open in a sheet and Done closes it', async ({ page }) => {
    const width = await page.evaluate(() => window.innerWidth);
    test.skip(width >= 768, 'The settings sheet only exists on phones');

    // Main view: neck, notes, key grid and Play; settings stay out of the way.
    await expect(page.getByTestId('fb-board')).toBeVisible();
    await expect(page.getByTestId('fb-mobile-notes')).toBeVisible();
    await expect(page.getByTestId('fb-key-C')).toBeVisible();
    await expect(page.getByTestId('fb-play')).toBeVisible();
    await expect(page.getByTestId('fb-mode-chord')).toHaveCount(0);

    const toggle = page.getByTestId('fb-controls-toggle');
    await openFretboardSettings(page);
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByTestId('fb-mode-chord')).toBeVisible();
    // The Done button is not hidden behind the app's bottom navigation.
    await expect(page.getByTestId('fb-sheet-done')).toBeInViewport({ ratio: 1 });

    await closeFretboardSettings(page);
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByTestId('fb-mode-chord')).toHaveCount(0);
  });

  test('leads with the neck, then the key grid and the info cards', async ({ page }) => {
    const board = await page.locator('[data-testid="fb-board"]').boundingBox();
    const keys = await page.locator('[data-testid="fb-key-C"]').boundingBox();
    const info = await page.locator('[data-testid="fb-info"]').boundingBox();

    expect(board).not.toBeNull();
    expect(keys).not.toBeNull();
    expect(info).not.toBeNull();
    expect(board!.y).toBeLessThan(keys!.y);
    expect(keys!.y).toBeLessThan(info!.y);
  });

  test('shows the rotate/scroll hint and keeps the page free of sideways scroll', async ({
    page,
  }) => {
    await expect(page.locator('[data-testid="fb-rotate-hint"]')).toBeVisible();

    const viewportWidth = await page.evaluate(() => window.innerWidth);
    const bodyWidth = await page.evaluate(() => document.body.scrollWidth);
    expect(bodyWidth).toBeLessThanOrEqual(viewportWidth + 1); // +1 for rounding

    const box = await page.locator('[data-testid="fb-board"]').boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(viewportWidth + 1);
  });

  test('the neck scrolls sideways at full size instead of shrinking', async ({ page }) => {
    const scroller = page.locator('[data-testid="fb-scroll"]');
    const metrics = await scroller.evaluate((el) => ({
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
    }));
    expect(metrics.scrollWidth).toBeGreaterThan(metrics.clientWidth);

    // Markers stay legible rather than collapsing with the viewport.
    const marker = await cell(page, HIGH_E, 5).boundingBox();
    expect(marker!.width).toBeGreaterThan(24);
    expect(marker!.height).toBeGreaterThan(24);

    // The far end of the neck is reachable by scrolling to it.
    await scroller.evaluate((el) => el.scrollTo({ left: el.scrollWidth }));
    await expect(cell(page, HIGH_E, 15)).toBeInViewport();
  });

  test('a position can be tapped to identify it', async ({ page }) => {
    const hasTouch = await page.evaluate(() => 'ontouchstart' in window);
    test.skip(!hasTouch, 'Touch-only test');

    await cell(page, HIGH_E, 5).tap();
    await expect(page.locator('[data-testid="fb-tapped"]')).toContainText('string 1');
    await expect(page.locator('[data-testid="fb-tapped"]')).toContainText('fret 5');
  });

  test('the settings sheet stays usable and applies changes to the neck', async ({ page }) => {
    const width = await page.evaluate(() => window.innerWidth);
    test.skip(width >= 768, 'The notes row and the sheet only exist on phones');
    test.fixme(isNarrowPhone(page), CHORDS_OVERFLOW);
    await page.locator('[data-testid="fb-key-C"]').click();
    await expect(cell(page, HIGH_E, 8)).toHaveAttribute('data-marker', 'root');

    await openFretboardSettings(page);
    await page.locator('[data-testid="fb-scale-select"]').selectOption('major');
    await page.locator('[data-testid="fb-toggle-intervals"]').click();
    await closeFretboardSettings(page);

    await expect(page.locator('[data-testid="fb-title"]')).toContainText('Major');
    await expect(cell(page, HIGH_E, 8)).toHaveText('R');
    // Major has seven tones, each a tile in the notes row.
    await expect(page.locator('[data-testid="fb-mobile-note"]')).toHaveCount(7);

    await openFretboardSettings(page);
    await page.locator('[data-testid="fb-mode-chord"]').click();
    await page.locator('[data-testid="fb-chord-minor"]').click();
    await closeFretboardSettings(page);
    await expect(page.locator('[data-testid="fb-mobile-note"]')).toHaveCount(3);

    // Still no sideways scroll on the page itself after all of that.
    const viewportWidth = await page.evaluate(() => window.innerWidth);
    const bodyWidth = await page.evaluate(() => document.body.scrollWidth);
    expect(bodyWidth).toBeLessThanOrEqual(viewportWidth + 1);
  });

  test('CAGED shapes and board finishes work on a phone too', async ({ page }) => {
    await openFretboardSettings(page);
    await page.locator('[data-testid="fb-caged-E"]').click();
    await expect(page.locator('[data-testid="fb-caged-zone-E"]')).toBeAttached();

    await page.locator('[data-testid="fb-style-mono"]').click();
    await closeFretboardSettings(page);
    await expect(page.locator('[data-testid="fb-svg"]')).toHaveAttribute('data-style', 'mono');

    await expect(page.locator('[data-testid="fb-caged-card-E"]')).toHaveAttribute(
      'data-active',
      'true'
    );
  });
});

test.describe('Fretboard Explorer — wide layout', { tag: ['@fretboard'] }, () => {
  test.beforeEach(async ({ loginAs, page }) => {
    test.setTimeout(90_000);
    test.skip(isStackedLayout(page), 'Wide-layout-only test');
    await loginAs('student');
    await openFretboard(page);
  });

  test('keeps the control rail beside the board and hides the rotate hint', async ({ page }) => {
    await expect(page.locator('[data-testid="fb-rotate-hint"]')).toBeHidden();

    const controls = await page.locator('[data-testid="fb-controls"]').boundingBox();
    const board = await page.locator('[data-testid="fb-board"]').boundingBox();
    const info = await page.locator('[data-testid="fb-info"]').boundingBox();

    // Design v2: two columns. The control rail sits left of the board, and the
    // info cards run in a row beneath the board, in the board's column.
    expect(controls!.x).toBeLessThan(board!.x);
    expect(info!.y).toBeGreaterThanOrEqual(board!.y + board!.height - 1);
    expect(info!.x).toBeGreaterThan(controls!.x + controls!.width - 1);
    // And the whole neck fits without a scroller.
    const metrics = await page.locator('[data-testid="fb-scroll"]').evaluate((el) => ({
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
    }));
    expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
  });
});
