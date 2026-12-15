import type { Locator, Page } from '@playwright/test';

/**
 * The teacher's per-skill status control in the skills checklist. It is a
 * shadcn (Radix) Select: a combobox trigger whose text is the status label.
 */
export const skillStatusControl = (page: Page, skillName: string): Locator =>
  page.getByRole('combobox', { name: `Skills: ${skillName}` });

const STATUS_LABEL = {
  developing: 'Developing',
  progressing: 'Progressing',
  proficient: 'Proficient',
  mastered: 'Mastered',
} as const;

export type SkillStatus = keyof typeof STATUS_LABEL;

/** Opens the status control of `skillName` and picks `status` (English UI). */
export async function pickSkillStatus(page: Page, skillName: string, status: SkillStatus) {
  await skillStatusControl(page, skillName).click();
  await page.getByRole('option', { name: STATUS_LABEL[status], exact: true }).click();
}

/** The label a control shows for `status`, for `toHaveText`. */
export const statusLabel = (status: SkillStatus): string => STATUS_LABEL[status];
