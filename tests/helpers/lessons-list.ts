import type { Locator, Page } from '@playwright/test';

/** The visible links from the lessons list to single lessons, on any width. */
export function lessonLinks(page: Page): Locator {
  return page
    .locator('a[href^="/dashboard/lessons/"]')
    .and(page.locator(':not([href$="/new"]):not([href*="/import"])'))
    .filter({ visible: true });
}
