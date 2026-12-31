import type { Browser, Page } from '@playwright/test';
import { writeFile } from 'node:fs/promises';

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
const SCALE = 2;
const RUN = Date.now();

/** One cut from one screen. */
type Part = {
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

/** A picture; its parts are stacked, top to bottom. */
type Shot = { file: string; parts: Part[] };

const TEACHER_SHOTS: Shot[] = [
  {
    file: 'after-lesson',
    parts: [
      {
        path: (s) => `/dashboard/lessons/${s.lessonId}`,
        expects: ['Knocking on Heavens Door', 'Ho Hey'],
        from: 'Knocking on Heavens Door',
        above: 66,
        height: 570,
      },
    ],
  },
  {
    file: 'student-songs',
    parts: [
      {
        path: (s) => `/dashboard/users/${s.student.profileId}`,
        tab: /^Repertuar/,
        expects: ['Whisky', 'Tolerancja'],
        from: 'Utwory, których uczeń się uczy',
        above: 60,
        height: 560,
      },
    ],
  },
  {
    file: 'homework',
    parts: [
      {
        path: (s) => `/dashboard/assignments/${s.assignmentId}`,
        expects: ['Refren Ho Hey ze śpiewem'],
        from: 'Refren Ho Hey ze śpiewem',
        // Reaches the top of the screen, so the picture is as tall as its neighbours.
        above: 200,
        height: 560,
      },
    ],
  },
];

// No single student screen holds the next lesson, the due date and the song stages.
const STUDENT_SHOTS: Shot[] = [
  {
    file: 'student-home',
    parts: [
      {
        path: () => '/dashboard',
        expects: ['Następna lekcja'],
        from: 'Następna lekcja',
        above: 22,
        // Ends above the card's button, which would be cut in half.
        height: 112,
      },
      {
        path: () => '/dashboard/assignments',
        expects: ['Rytm G–D–Am', 'Termin'],
        from: 'Rytm G–D–Am',
        above: 32,
        height: 186,
      },
      {
        path: () => '/dashboard',
        expects: ['Zapamiętany', 'Opanowany'],
        // Below the card's header: its filter tabs do not fit a phone.
        from: 'Knocking on Heavens Door',
        above: 12,
        height: 222,
      },
    ],
  },
];

/** Dev-only UI: the Next.js badge and the database indicator. */
async function hideDevChrome(page: Page): Promise<void> {
  await page.addStyleTag({
    content: 'nextjs-portal,[data-testid="db-connection-indicator"]{display:none!important}',
  });
}

async function cut(page: Page, studio: ShotStudio, file: string, part: Part): Promise<Buffer> {
  await page.goto(part.path(studio), { waitUntil: 'domcontentloaded' });
  await settle(page);
  if (part.tab) await page.getByRole('tab', { name: part.tab }).click();
  for (const text of part.expects) {
    await test.expect(page.getByText(text).filter({ visible: true }).first()).toBeVisible();
  }
  await hideDevChrome(page);
  const debug = process.env.FOR_TEACHERS_SHOTS_DEBUG;
  if (debug) await page.screenshot({ path: `${debug}/${file}.png`, fullPage: true });

  const anchor = page.getByText(part.from).filter({ visible: true }).first();
  const top = await anchor.evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
  const y = Math.max(0, top - (part.above ?? 24));
  return page.screenshot({ clip: { x: 0, y, width: WIDTH, height: part.height } });
}

/** Lay the cuts under each other on a blank page and take that. */
async function stack(page: Page, cuts: Buffer[], height: number): Promise<Buffer> {
  const images = cuts.map(
    (png) =>
      `<img width="${WIDTH}" style="display:block" src="data:image/png;base64,${png.toString('base64')}">`
  );
  await page.setContent(`<body style="margin:0">${images.join('')}</body>`);
  return page.screenshot({ clip: { x: 0, y: 0, width: WIDTH, height } });
}

async function capture(page: Page, studio: ShotStudio, shot: Shot): Promise<void> {
  const cuts: Buffer[] = [];
  for (const part of shot.parts) cuts.push(await cut(page, studio, shot.file, part));
  const height = shot.parts.reduce((sum, part) => sum + part.height, 0);
  const picture = cuts.length === 1 ? cuts[0] : await stack(page, cuts, height);
  await writeFile(`${OUT}/${shot.file}.png`, picture);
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
    deviceScaleFactor: SCALE,
    locale: 'pl-PL',
    timezoneId: 'Europe/Warsaw',
    colorScheme: 'light',
    reducedMotion: 'reduce',
  });
  try {
    const page = await context.newPage();
    await signInOwnAccount(page, account);
    await context.addCookies([{ name: 'NEXT_LOCALE', value: 'pl', url: baseURL }]);
    for (const shot of shots) await capture(page, studio, shot);
  } finally {
    await context.close();
  }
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
