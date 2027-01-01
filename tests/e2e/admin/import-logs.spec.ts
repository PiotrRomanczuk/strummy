import { test, expect } from '../../fixtures';
import { adminClient, adminEmail } from '../../helpers/seed-ids';

/**
 * The list only renders when there is at least one log row: a fresh stack has
 * none and shows the empty state instead. The spec seeds its own row (unique
 * title) and deletes exactly that row afterwards. RLS lets a user read only
 * their own logs, so the row belongs to the admin's sign-in account
 * (`profiles.user_id`, not the profile id).
 */
const SONG_TITLE = `E2E Import Log ${Date.now()}`;
let seededLogId: string | null = null;

test.describe('Admin Import Logs', { tag: ['@admin', '@import-logs'] }, () => {
  test.beforeAll(async () => {
    const db = adminClient();
    const { data: admin, error: adminError } = await db
      .from('profiles')
      .select('user_id')
      .eq('email', adminEmail())
      .single();
    if (adminError || !admin?.user_id)
      throw adminError ?? new Error('admin has no sign-in account');
    const { data, error } = await db
      .from('apple_shortcut_song_import_log')
      .insert({
        song_title: SONG_TITLE,
        song_artist: 'E2E Artist',
        status: 'success',
        source: 'api',
        user_id: admin.user_id,
      })
      .select('id')
      .single();
    if (error) throw error;
    seededLogId = data.id;
  });

  test.afterAll(async () => {
    if (seededLogId) {
      await adminClient().from('apple_shortcut_song_import_log').delete().eq('id', seededLogId);
    }
  });

  test.beforeEach(async ({ loginAs }) => {
    await loginAs('admin');
  });

  test('import logs table renders', async ({ page }) => {
    await page.goto('/dashboard/admin/import-logs');
    await page.waitForLoadState('networkidle');

    await expect(page.getByRole('heading', { name: /import logs|dzienniki importu/i })).toBeVisible(
      { timeout: 15_000 }
    );

    // The seeded row. Not the list's grid: its first one is the column header,
    // which is hidden on phones and tablets.
    await expect(page.getByText(SONG_TITLE).filter({ visible: true }).first()).toBeVisible();
  });
});
