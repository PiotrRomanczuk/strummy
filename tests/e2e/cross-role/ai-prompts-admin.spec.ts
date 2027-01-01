import { test, expect } from '../../fixtures';
import { AI_OFF_REASON, IS_AI_ENABLED } from '../../helpers/ai';
import { adminClient } from '../../helpers/seed-ids';
import { insertRow } from '../../helpers/seed-rows';

/**
 * An admin edits an AI prompt template and the change is stored. That nobody
 * else opens the page is `app/dashboard/admin/admin-pages.rls.test.tsx`.
 */
const RUN = Date.now();
const NAME = `e2e-prompt-${RUN}`;

test.describe('AI Prompts Administration', { tag: ['@cross-role', '@prompts'] }, () => {
  test.skip(!IS_AI_ENABLED, AI_OFF_REASON);
  let promptId = '';

  test.beforeAll(async () => {
    promptId = await insertRow(adminClient(), 'ai_prompt_templates', {
      name: NAME,
      description: `E2E prompt ${RUN}`,
      category: 'custom',
      prompt_template: 'You are an AI assistant for tests. Hello {{name}}',
      variables: ['name'],
      is_system: false,
      is_active: true,
    });
  });

  test.afterAll(async () => {
    if (promptId) await adminClient().from('ai_prompt_templates').delete().eq('id', promptId);
  });

  test('an admin edits a prompt and the new text is stored', async ({ page, loginAs }) => {
    const edited = `Edited by the E2E run ${RUN}. Hello {{name}}`;
    await loginAs('admin');
    await page.goto('/dashboard/admin/prompts');
    await expect(page.getByRole('heading', { level: 1, name: 'AI prompts' })).toBeVisible();

    const card = page.getByTestId('prompt-card').filter({ hasText: NAME });
    await card.getByRole('button', { name: 'Edit', exact: true }).click();
    await card.getByRole('textbox').fill(edited);
    await card.getByRole('button', { name: 'Save changes' }).click();
    await expect(card.getByRole('button', { name: 'Edit', exact: true })).toBeVisible({
      timeout: 15_000,
    });
    await expect(card).toContainText(edited);

    const { data } = await adminClient()
      .from('ai_prompt_templates')
      .select('prompt_template')
      .eq('id', promptId)
      .single();
    expect(data?.prompt_template).toBe(edited);
  });
});
