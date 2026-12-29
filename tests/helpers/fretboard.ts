import { expect, type Locator, type Page } from '@playwright/test';
import { isPhoneViewport } from './viewport';

/**
 * Shared vocabulary for the Fretboard Explorer specs.
 *
 * The board is one SVG: six strings × (open + 15 frets), each position a
 * focusable `fb-cell-{row}-{fret}` group carrying `data-note`, `data-active`,
 * `data-root`, `data-interval`, `data-hidden` and `data-marker`. Row 0 is the
 * high E string, row 5 the low E — the order they are drawn in.
 *
 * Cell positions are deterministic from music theory, so the specs name them
 * by string and fret rather than by fixture data. On the high E string the
 * note at fret f is CHROMATIC[(4 + f) % 12]:
 *   fret 0 → E, 3 → G, 5 → A, 8 → C, 9 → C#, 10 → D, 12 → E
 */

export const HIGH_E = 0;
export const B_STRING = 1;
export const G_STRING = 2;
export const D_STRING = 3;
export const A_STRING = 4;
export const LOW_E = 5;

/** 6 strings × (open + 15 frets). */
export const TOTAL_CELLS = 96;

/** Open the in-app tool and wait until it is actually interactive. */
export async function openFretboard(page: Page, query = ''): Promise<void> {
  await page.goto(`/dashboard/fretboard${query}`);
  await waitForFretboardReady(page);
}

/**
 * Below 768px the settings (mode, scale/chord, CAGED, display, style, sound)
 * live in a bottom sheet opened from the title bar; only the key grid, the
 * notes row and Play stay on the main view. Specs that drive those settings
 * open the sheet first and close it with "Done" before touching the board.
 * No-op on wider layouts, where the toggle is not rendered.
 */
export async function openFretboardSettings(page: Page): Promise<void> {
  const toggle = page.getByTestId('fb-controls-toggle');
  if (!(await toggle.isVisible())) return;
  // A click before hydration is dropped, so retry until the sheet is there.
  await expect(async () => {
    await toggle.click();
    await expect(page.getByRole('dialog')).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 30_000 });
}

/** Close the phone settings sheet with its "Done" button (no-op when closed). */
export async function closeFretboardSettings(page: Page): Promise<void> {
  const done = page.getByTestId('fb-sheet-done');
  if (!(await done.isVisible())) return;
  await done.click();
  await expect(page.getByRole('dialog')).toBeHidden();
}

/**
 * Why the feature-by-feature specs do not run on phones: they drive the control
 * rail, which a phone does not have, and what they check (theory, sound, links)
 * does not depend on the width. The phone layout has a spec of its own.
 */
export const RAIL_ONLY =
  'Drives the control rail; phones are covered by tests/e2e/mobile/fretboard-mobile.spec.ts';

/** Do something in the settings, wherever they are: the rail, or the phone sheet. */
export async function inFretboardSettings(page: Page, act: () => Promise<void>): Promise<void> {
  await openFretboardSettings(page);
  await act();
  await closeFretboardSettings(page);
}

/**
 * On a 320px screen the seven chords of a key push the page wider than the
 * screen, and touches then miss their target: a spec that picks a seven-note
 * scale cannot pass there until that is fixed.
 */
export const CHORDS_OVERFLOW = 'The chords of a key do not fit a 320px screen (OpenProject #4208)';

/**
 * Open the free public tool at `/fretboard` — the same board, no account.
 * Never call `loginAs` before this: the point of the page is that a stranger
 * can use it, and a signed-in session hides the very links under test.
 */
export async function openPublicFretboard(page: Page, query = ''): Promise<void> {
  await page.goto(`/fretboard${query}`);
  await waitForFretboardReady(page);
}

/**
 * Wait for hydration, not just for pixels.
 *
 * The board is server-rendered, so it is on screen *before* React has attached
 * its handlers, and an interaction landing in that window is silently dropped:
 * the first CI run lost a `selectOption` exactly that way — the DOM value
 * changed, React never heard about it, and the scale stayed on the default
 * while every later interaction worked.
 *
 * The mute button is the proof that the client has taken over. The playback
 * panel reads WebAudio support through `useSyncExternalStore`, whose *server*
 * snapshot is "unsupported", so the button ships hidden from the server and
 * unhides only once the browser re-renders it.
 */
export async function waitForFretboardReady(page: Page): Promise<void> {
  // Arriving from an app page (a signed-in visitor), the old and the new tree
  // overlap for a moment and two boards are in the DOM; a strict locator
  // throws on that instant. Wait for exactly one board before reading it.
  await expect(page.locator('[data-testid="fb-board"]')).toHaveCount(1, { timeout: 45_000 });
  await expect(page.locator('[data-testid="fb-board"]')).toBeVisible({ timeout: 45_000 });
  // Below 768px the mute button sits in the settings sheet, which is closed;
  // the title bar's toggle is the proof there. The server renders the wide
  // tree, so the toggle exists only once the client has taken over.
  const width = page.viewportSize()?.width ?? 1280;
  const proof = width < 768 ? 'fb-controls-toggle' : 'fb-mute';
  await expect(page.getByTestId(proof)).toBeVisible({ timeout: 30_000 });
}

/** One position on the neck. */
export function cell(page: Page, row: number, fret: number): Locator {
  return page.locator(`[data-testid="fb-cell-${row}-${fret}"]`);
}

/** How a position is drawn: root · active · chromatic · dim · hidden. */
export async function markerOf(page: Page, row: number, fret: number): Promise<string | null> {
  return cell(page, row, fret).getAttribute('data-marker');
}

/** The scale/chord tone chips in the info rail. */
export function noteChips(page: Page): Locator {
  return page.locator('[data-testid="fb-note-chip"]');
}
