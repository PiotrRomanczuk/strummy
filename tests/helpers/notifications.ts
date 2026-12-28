import type { Page } from '@playwright/test';
import { isPhoneViewport } from './viewport';

/**
 * Marks one unread notification that has no link of its own as read, on any
 * width: with the "Mark read" button of its row, or, on a phone, where that
 * button is not shown, with a touch on the row.
 */
export async function markNotificationRead(page: Page, title: string): Promise<void> {
  const heading = page.getByText(title, { exact: true });
  if (isPhoneViewport(page)) {
    // A transparent button covers the row and takes the touch, so the click
    // lands on it and not on the text it is aimed at; `force` allows that.
    await heading.click({ force: true });
    return;
  }
  // The innermost container holding both the title and a "Mark read" button is
  // this notification's row.
  await page
    .locator('div')
    .filter({ has: heading })
    .filter({ has: page.getByRole('button', { name: 'Mark read' }) })
    .last()
    .getByRole('button', { name: 'Mark read' })
    .click();
}
