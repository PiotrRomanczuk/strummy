import type { PromptTemplateRow } from '@/app/actions/admin/prompts';
import { TEST_ACCOUNT_MUTATION_ERROR } from '@/lib/auth/test-account-guard';

export type PromptGroup = {
  category: PromptTemplateRow['category'];
  items: PromptTemplateRow[];
};

/** Longer than this (characters or lines) the template starts collapsed. */
const COLLAPSE_CHARS = 280;
const COLLAPSE_LINES = 5;

/** Groups templates by category, keeping the order the query returned. */
export function groupByCategory(prompts: PromptTemplateRow[]): PromptGroup[] {
  const groups = new Map<PromptTemplateRow['category'], PromptTemplateRow[]>();
  for (const prompt of prompts) {
    const items = groups.get(prompt.category) ?? [];
    items.push(prompt);
    groups.set(prompt.category, items);
  }
  return Array.from(groups, ([category, items]) => ({ category, items }));
}

export function isLongTemplate(text: string): boolean {
  return text.length > COLLAPSE_CHARS || text.split('\n').length > COLLAPSE_LINES;
}

export function variableNames(variables: PromptTemplateRow['variables']): string[] {
  if (!variables || typeof variables !== 'object' || Array.isArray(variables)) return [];
  return Object.keys(variables);
}

export type SaveErrorKind = 'testAccount' | 'forbidden' | 'failed';

/** The action's raw message is never shown; it is mapped to a translated one. */
export function classifySaveError(error: string): SaveErrorKind {
  if (error === TEST_ACCOUNT_MUTATION_ERROR) return 'testAccount';
  if (error.startsWith('Unauthorized')) return 'forbidden';
  return 'failed';
}
