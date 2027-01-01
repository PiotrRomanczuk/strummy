import { test, expect } from '../../fixtures';
import { adminClient, getTeacherId } from '../../helpers/seed-ids';
import { purgeByToken } from '../../helpers/purge';
import { submitSongsSearch } from '../../helpers/songs-list';

/**
 * A draft song is for staff (migration 20261224110000): a student does not see
 * it in the library and cannot open it by URL; a teacher sees both and the edit
 * form of a draft offers "Publish".
 */

const token = Date.now();
const PUBLISHED_TITLE = `E2E Draft Pub ${token}`;
const DRAFT_TITLE = `E2E Draft Hid ${token}`;

let publishedId = '';
let draftId = '';

test.describe.configure({ mode: 'serial' });

test.describe('Song drafts across roles', { tag: ['@cross-role', '@songs'] }, () => {
  test.beforeAll(async () => {
    const db = adminClient();
    const created_by = await getTeacherId(db);
    const { data, error } = await db
      .from('songs')
      .insert([
        { title: PUBLISHED_TITLE, author: 'E2E', level: 'beginner', is_draft: false, created_by },
        { title: DRAFT_TITLE, author: 'E2E', level: 'beginner', is_draft: true, created_by },
      ])
      .select('id, title');
    expect(error, `song seed failed: ${error?.message}`).toBeNull();
    publishedId = data!.find((s) => s.title === PUBLISHED_TITLE)!.id;
    draftId = data!.find((s) => s.title === DRAFT_TITLE)!.id;
  });

  test.afterAll(() => purgeByToken('songs', 'title', token));

  test('DR1 a student finds the published song, not the draft, and cannot open it', async ({
    page,
    loginAs,
  }) => {
    await loginAs('student');
    await page.goto('/dashboard/songs');
    await submitSongsSearch(page, String(token));

    await expect(page.getByRole('link', { name: PUBLISHED_TITLE })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByRole('link', { name: DRAFT_TITLE })).toHaveCount(0);

    await page.goto(`/dashboard/songs/${draftId}`);
    await expect(page.getByRole('heading', { name: /no such song/i })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText(DRAFT_TITLE)).toHaveCount(0);

    // Control: the published one opens.
    await page.goto(`/dashboard/songs/${publishedId}`);
    await expect(page.getByRole('heading', { name: PUBLISHED_TITLE }).first()).toBeVisible({
      timeout: 15_000,
    });
  });

  test('DR2 a teacher sees both and the draft offers Publish', async ({ page, loginAs }) => {
    await loginAs('teacher');
    await page.goto('/dashboard/songs');
    await submitSongsSearch(page, String(token));

    await expect(page.getByRole('link', { name: PUBLISHED_TITLE })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByRole('link', { name: DRAFT_TITLE })).toBeVisible();

    await page.goto(`/dashboard/songs/${draftId}/edit`);
    await expect(page.getByTestId('song-save').first()).toHaveText(/publish/i, {
      timeout: 20_000,
    });
  });
});
