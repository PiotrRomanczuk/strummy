import { test, expect } from '../../fixtures';
import { adminClient, getStudentId } from '../../helpers/seed-ids';
import { purgeByToken } from '../../helpers/purge';

/**
 * A teacher imports a pasted song list into a student's repertoire
 * (/dashboard/users/<student>/import, components/users/student-import).
 *
 *  SI1 — a line without a date: "Check" saves nothing, "Import" creates the
 *        song as a draft and puts it in the student's repertoire as `to_learn`.
 *        The text path only: no AI parser is involved.
 */

const token = Date.now();
const TITLE = `Zqxv Import ${token} Kwazar`;

test.describe.configure({ mode: 'serial' });

test.describe('Teacher imports songs for a student', { tag: ['@teacher', '@songs'] }, () => {
  let studentId = '';

  test.beforeAll(async () => {
    studentId = await getStudentId(adminClient());
  });

  test.afterAll(async () => {
    const db = adminClient();
    const { data: songs } = await db.from('songs').select('id').like('title', `%${token}%`);
    const ids = (songs ?? []).map((song) => song.id);
    if (ids.length > 0) {
      await db.from('student_repertoire').delete().in('song_id', ids);
      await db.from('song_status_history').delete().in('song_id', ids);
    }
    await purgeByToken('songs', 'title', token);
  });

  test('SI1 Check saves nothing, Import adds a draft song to the repertoire', async ({
    page,
    loginAs,
  }) => {
    await loginAs('teacher');
    await page.goto(`/dashboard/users/${studentId}/import`);

    await page.locator('#song-import-list').fill(TITLE);

    await page.getByRole('button', { name: 'Check', exact: true }).click();
    await expect(page.getByText('Checked: nothing was saved')).toBeVisible({ timeout: 20_000 });
    const { data: afterCheck } = await adminClient()
      .from('songs')
      .select('id')
      .like('title', `%${token}%`);
    expect(afterCheck).toHaveLength(0);

    await page.getByRole('button', { name: /^Import 1 song$/ }).click();
    await expect(page.getByText('✓ Import finished')).toBeVisible({ timeout: 30_000 });

    const { data: songs } = await adminClient()
      .from('songs')
      .select('id, is_draft')
      .eq('title', TITLE);
    expect(songs).toHaveLength(1);
    expect(songs![0].is_draft).toBe(true);

    const { data: rows } = await adminClient()
      .from('student_repertoire')
      .select('current_status, is_active')
      .eq('student_id', studentId)
      .eq('song_id', songs![0].id);
    expect(rows).toEqual([{ current_status: 'to_learn', is_active: true }]);
  });
});
