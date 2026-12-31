import type { Browser, Page } from '@playwright/test';

import { test } from '../../fixtures';
import { signInOwnAccount, type OwnAccount } from '../../helpers/own-account';
import { settle } from '../../helpers/screenshot';
import { removeShotStudio, seedShotStudio, type ShotStudio } from './for-teachers.shots.seed';

/**
 * The four phone pictures on `/for-teachers` (`public/for-teachers/*.png`).
 *
 * Opt-in: rewrites committed files, so CI skips it. Retake with
 * `npx playwright test tests/e2e/manual/for-teachers.shots.spec.ts --project="Desktop Chrome"`
 * against the dev stack. `FOR_TEACHERS_SHOTS_DEBUG=<dir>` also saves whole pages.
 */

const OUT = 'public/for-teachers';
const WIDTH = 390;
const RUN = Date.now();

type Shot = {
  file: string;
  path: (studio: ShotStudio) => string;
  /** Text that must be on screen: the point of the picture. */
  expects: string[];
  /** The crop starts just above this text and is `height` CSS px tall. */
  from: string;
  /** Room kept above that text, CSS px (default 24). */
  above?: number;
  height: number;
  /** Tab to open before shooting. */
  tab?: RegExp;
};

const TEACHER_SHOTS: Shot[] = [
  {
    file: 'after-lesson',
    path: (s) => `/dashboard/lessons/${s.lessonId}`,
    expects: ['Do ćwiczenia', 'Knocking on Heavens Door'],
    from: 'Ola Przykładowa',
    above: 32,
    height: 620,
  },
  {
    file: 'student-songs',
    path: (s) => `/dashboard/users/${s.student.profileId}`,
    tab: /^Repertuar/,
    expects: ['Whisky', 'Tolerancja'],
    from: 'Utwory, których uczeń się uczy',
    above: 60,
    height: 560,
  },
  {
    file: 'homework',
    path: (s) => `/dashboard/assignments/${s.assignmentId}`,
    expects: ['Refren Ho Hey ze śpiewem'],
    from: 'Refren Ho Hey ze śpiewem',
    above: 16,
    height: 520,
  },
];

const STUDENT_SHOTS: Shot[] = [
  {
    file: 'student-home',
    path: () => '/dashboard',
    expects: ['Rytm G–D–Am'],
    from: 'Cześć',
    above: 28,
    height: 576,
  },
];

/** Dev-only UI: the Next.js badge and the database indicator. */
async function hideDevChrome(page: Page): Promise<void> {
  await page.addStyleTag({
    content: 'nextjs-portal,[data-testid="db-connection-indicator"]{display:none!important}',
  });
}

async function capture(page: Page, studio: ShotStudio, shot: Shot): Promise<void> {
  await page.goto(shot.path(studio), { waitUntil: 'domcontentloaded' });
  await settle(page);
  if (shot.tab) await page.getByRole('tab', { name: shot.tab }).click();
  for (const text of shot.expects) {
    await test.expect(page.getByText(text).filter({ visible: true }).first()).toBeVisible();
  }
  await hideDevChrome(page);
  const debug = process.env.FOR_TEACHERS_SHOTS_DEBUG;
  if (debug) await page.screenshot({ path: `${debug}/${shot.file}.png`, fullPage: true });

  const anchor = page.getByText(shot.from).filter({ visible: true }).first();
  const top = await anchor.evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
  await page.screenshot({
    path: `${OUT}/${shot.file}.png`,
    clip: { x: 0, y: Math.max(0, top - (shot.above ?? 24)), width: WIDTH, height: shot.height },
  });
}

async function shoot(
  browser: Browser,
  baseURL: string,
  account: OwnAccount,
  studio: ShotStudio,
  shots: Shot[]
): Promise<void> {
  const context = await browser.newContext({
    baseURL,
    // Tall on purpose: the fixed bars then sit below every crop.
    viewport: { width: WIDTH, height: 1600 },
    deviceScaleFactor: 2,
    locale: 'pl-PL',
    timezoneId: 'Europe/Warsaw',
    colorScheme: 'light',
    reducedMotion: 'reduce',
  });
  const page = await context.newPage();
  await signInOwnAccount(page, account);
  await context.addCookies([{ name: 'NEXT_LOCALE', value: 'pl', url: baseURL }]);
  for (const shot of shots) await capture(page, studio, shot);
  await context.close();
}

test.describe('Pictures for /for-teachers', { tag: ['@manual', '@screenshots'] }, () => {
  test.skip(!!process.env.CI, 'opt-in: retakes committed pictures');
  test.setTimeout(10 * 60_000);
  let studio: ShotStudio | undefined;

  test.beforeAll(async () => {
    studio = await seedShotStudio(RUN);
  });

  test.afterAll(async () => {
    await removeShotStudio(RUN, studio);
  });

  test('four phone screenshots', async ({ browser, baseURL }) => {
    await shoot(browser, baseURL!, studio!.teacher, studio!, TEACHER_SHOTS);
    await shoot(browser, baseURL!, studio!.student, studio!, STUDENT_SHOTS);
  });
});
