import { expect, test } from '../../fixtures';

import {
  HOME_ITEM,
  getSidebarGroups,
  type RoleFlags,
} from '../../../components/dashboard/sidebar/sidebar.helpers';
import enMessages from '../../../messages/en.json';

/**
 * DASH-002 sidebar.
 *
 * This spec used to hardcode the visible/hidden list, which made it a running
 * record of what the sidebar looked like on the day it was written. Items have
 * since been individually revealed (fretboard, repertoire, practice, ai/ai-chat
 * on 2026-07-19; skills on 2026-07-22 per CHT-2) and relabelled ("My Songs" →
 * "Song Library" per SNG-6), and each of those shipped as a deliberate product
 * decision while the spec kept asserting the old shape — six stale assertions
 * across the three roles, all failing against a correct app.
 *
 * So the completeness check now derives from `sidebar.helpers`, the same module
 * the sidebar renders from: reveals and relabels flow through automatically,
 * while a rendering bug (config says an item is there, the DOM disagrees — or a
 * stray item the config excludes) still fails.
 *
 * That alone can't catch a *wrong config*, since it would agree with itself.
 * The cross-role guards below cover that: they assert the things that must hold
 * regardless of what the config says, and they are the assertions worth
 * breaking the build over.
 *
 * Deriving from the config had one blind spot, closed 2026-08-15 (SKL-2): the
 * completeness check compared `data-nav-item`, which carries `label`, while the
 * sidebar renders `t(id)`. Those are two different strings and nothing compared
 * them, so a student's "Practice Tools" entry displayed "Skills" for weeks with
 * this spec green. `renderedNavPairs` now pins label against rendered text.
 *
 * Since the Claude Design shell (2026-10-10) the rail holds groups only:
 * Dashboard is the first item of the first group, Notifications is the top-bar
 * bell and Settings sits in the account menu. "People" is now "Students".
 */

const ROLES: Record<'admin' | 'teacher' | 'student', RoleFlags> = {
  admin: { isAdmin: true, isTeacher: false, isStudent: false },
  teacher: { isAdmin: false, isTeacher: true, isStudent: false },
  student: { isAdmin: false, isTeacher: false, isStudent: true },
};

/** Every label the rail should render for a role (unique, like the DOM read). */
function expectedNavLabels(flags: RoleFlags): string[] {
  return [...new Set(getSidebarGroups(flags).flatMap((g) => g.items.map((i) => i.label)))].sort();
}

/**
 * "Lab" is the owner's private data hub: the sidebar adds it only when the
 * server has PRIVATE_DATA_DIR set (menu.constants.ts, `hasPrivateData`), so it
 * shows on a developer's machine and never in CI. The config this spec derives
 * from has no private data, so the entry is environment, not drift.
 */
const ENV_ONLY_NAV_LABELS = new Set(['Lab']);

/** Unique `data-nav-item` labels in the DOM (desktop and mobile both render). */
async function renderedNavLabels(page: import('@playwright/test').Page): Promise<string[]> {
  const labels = await page
    .locator('[data-nav-item]')
    .evaluateAll((els) => els.map((e) => e.getAttribute('data-nav-item') ?? ''));
  return [...new Set(labels.filter((l) => l && !ENV_ONLY_NAV_LABELS.has(l)))].sort();
}

/**
 * (`data-nav-item`, visible text) for every rendered item.
 *
 * The two differ by construction: `SidebarNavItem` sets `data-nav-item={label}`
 * but renders `{t(id)}`. Everything above reads only the attribute, so a config
 * whose `label` and `Nav[id]` disagree looks perfectly healthy here — which is
 * exactly how a student's "Practice Tools" entry rendered the word "Skills"
 * (it shared the teacher entry's `id: 'skills'`) for weeks with this spec green.
 * SKL-2, 2026-08-15.
 */
async function renderedNavPairs(
  page: import('@playwright/test').Page
): Promise<Record<string, string>> {
  // The sidebar only: the phone bar also carries data-nav-item but shows short
  // labels on purpose ("Home" for Dashboard, #3755), checked in its unit test.
  const pairs = await page
    .getByTestId('dashboard-sidebar')
    .locator('[data-nav-item]')
    .evaluateAll((els) =>
      els.map((e) => [e.getAttribute('data-nav-item') ?? '', (e.textContent ?? '').trim()])
    );
  return Object.fromEntries(pairs.filter(([label]) => label && !ENV_ONLY_NAV_LABELS.has(label)));
}

/**
 * Every item a role gets, as (label, `Nav[id]`) — the two halves that must agree.
 *
 * Deriving the expectation from `id` and comparing it to a DOM that also renders
 * from `id` would agree with itself and prove nothing (the trap this spec's
 * header names). The load-bearing invariant is different: **the `label` an item
 * declares must be the text a person actually reads.** `label` is the name the
 * config, this spec and every reviewer reason about; `Nav[id]` is what ships to
 * the screen. When they drift, the config becomes fiction — which is precisely
 * what happened when a student's "Practice Tools" rendered as "Skills".
 */
function navLabelPairs(flags: RoleFlags): { id: string; label: string; message: string }[] {
  const nav = enMessages.Nav as Record<string, string>;
  const items = getSidebarGroups(flags).flatMap((g) => g.items);
  return items.map((i) => ({ id: i.id, label: i.label, message: nav[i.id] }));
}

/**
 * The desktop `<aside>` is hidden below `md`; on a phone the items are split
 * between the bottom bar and the "More" sheet. Returns the container whose
 * items should be VISIBLE, opening the sheet on a phone.
 */
async function openNav(page: import('@playwright/test').Page) {
  // Decide by width, not by `isVisible()`: right after sign-in the bar may
  // not be painted yet, which sent phones to the hidden desktop <aside>.
  if ((page.viewportSize()?.width ?? 1280) < 768) {
    const trigger = page.getByTestId('mobile-nav-more');
    const sheet = page.getByTestId('mobile-nav-more-sheet');
    // A click before hydration opens nothing; retry until the sheet shows.
    await expect(async () => {
      if (!(await sheet.isVisible())) await trigger.click();
      await expect(sheet).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 20_000 });
    return page.locator('[data-testid="mobile-nav"], [data-testid="mobile-nav-more-sheet"]');
  }
  return page.locator('aside[aria-label="Dashboard navigation"]');
}

test.describe('DASH-002 sidebar', () => {
  for (const role of ['admin', 'teacher', 'student'] as const) {
    test(`${role} sidebar renders exactly the items the menu config declares`, async ({
      page,
      loginAs,
    }) => {
      await loginAs(role);
      const nav = await openNav(page);
      await expect(nav.locator(`[data-nav-item="${HOME_ITEM.label}"]`).first()).toBeVisible();

      const expected = expectedNavLabels(ROLES[role]);
      // Set equality would pass vacuously if both sides came back empty (a
      // broken import, a sidebar that rendered nothing). Pin a floor first.
      expect(expected.length, 'expected nav must not be empty').toBeGreaterThan(5);

      expect(await renderedNavLabels(page)).toEqual(expected);
    });

    test(`${role} sidebar renders the label each item claims`, async ({ page, loginAs }) => {
      const pairs = navLabelPairs(ROLES[role]);

      for (const { id, label, message } of pairs) {
        // A missing key is a render-time throw in next-intl, not a silent
        // fallback — an undefined here is a crash waiting for this role.
        expect(message, `Nav message missing for id "${id}"`).toBeTruthy();
        // The divergence itself. Two names for one item is how "Practice Tools"
        // shipped reading "Skills"; keeping them equal is what makes the config
        // describe the product rather than merely accompany it.
        expect(message, `nav item "${id}" is labelled "${label}" but renders "${message}"`).toBe(
          label
        );
      }

      await loginAs(role);
      await openNav(page);

      // ...and the DOM agrees with both.
      expect(await renderedNavPairs(page)).toEqual(
        Object.fromEntries(pairs.map((p) => [p.label, p.label]))
      );
    });
  }

  test(
    'a student is never offered teacher-only surfaces',
    { tag: '@prod-safe' },
    async ({ page, loginAs }) => {
      await loginAs('student');
      const pairs = await renderedNavPairs(page);
      // Check both what the config calls an item and what the student actually
      // reads on screen — the two are different strings (see `renderedNavPairs`),
      // and only the second one is what a person can act on.
      const rendered = [...Object.keys(pairs), ...Object.values(pairs)];

      // Roster and admin tooling are the teacher's, not the student's. Unlike the
      // reveal/relabel churn above, these must not appear no matter how the core
      // loop is trimmed — a student seeing them is a real access-model bug.
      for (const forbidden of ['Students', 'Health Monitor', 'Logs', 'Cohorts']) {
        expect(rendered, `student must not see "${forbidden}"`).not.toContain(forbidden);
      }
    }
  );

  test('teacher and admin share one teaching surface', async ({ page, loginAs }) => {
    // The owner is currently the only teacher, so admin deliberately gets the
    // teacher sidebar (see menuConfig: both roles take the same branch) plus
    // the admin-only logs (F11.6, 2026-10-11) and the repertoire statistics,
    // which took over the data-quality report (SNG-13/14, 2026-11-16), the
    // leads from the public /for-teachers form (#1214, 2026-11-27) and the
    // owner's recording path (SNG-19, 2027-01-02). Pinned here so any further
    // split is a conscious change, not a silent one.
    const adminOnly = [
      'Logs',
      'Import Logs',
      'Recording Path',
      'Repertoire Stats',
      'Teacher Leads',
    ];
    expect(expectedNavLabels(ROLES.admin).filter((l) => !adminOnly.includes(l))).toEqual(
      expectedNavLabels(ROLES.teacher)
    );
    for (const label of adminOnly) {
      expect(expectedNavLabels(ROLES.admin)).toContain(label);
      expect(expectedNavLabels(ROLES.teacher)).not.toContain(label);
    }

    await loginAs('teacher');
    const nav = await openNav(page);
    for (const core of ['Lessons', 'Songs', 'Assignments', 'Students']) {
      await expect(nav.locator(`[data-nav-item="${core}"]`).first()).toBeVisible();
    }
  });
});
