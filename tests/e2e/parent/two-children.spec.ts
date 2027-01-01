import { test, expect } from '../../fixtures';
import { createOwnAccount, signInOwnAccount, type OwnAccount } from '../../helpers/own-account';
import { purgeAccountsByToken, purgeByToken } from '../../helpers/purge';
import { adminClient, getTeacherId } from '../../helpers/seed-ids';
import { insertRow } from '../../helpers/seed-rows';

/**
 * A parent with two children switches between them: each child's page shows
 * that child's homework and not the other's. Another family's child is
 * `family-isolation.spec.ts`.
 */
const RUN = Date.now();
const CHILDREN = ['Alpha', 'Bravo'].map((tag) => ({
  name: `Flow Sibling ${tag} ${RUN}`,
  homework: `Flow Homework ${tag} ${RUN}`,
}));

test.describe('Parent with two children', { tag: ['@parent'] }, () => {
  let parent: OwnAccount;

  test.beforeAll(async () => {
    const db = adminClient();
    parent = await createOwnAccount(RUN, 'siblings', { is_parent: true });
    const teacherId = await getTeacherId(db);
    for (const { name, homework } of CHILDREN) {
      const childId = await insertRow(db, 'profiles', {
        full_name: name,
        is_student: true,
        is_shadow: true,
        parent_id: parent.profileId,
      });
      await insertRow(db, 'assignments', {
        teacher_id: teacherId,
        student_id: childId,
        title: homework,
        status: 'not_started',
      });
    }
  });

  test.afterAll(async () => {
    await purgeByToken('assignments', 'title', RUN);
    // Children first: a parent cannot go while a child still points at it.
    await purgeByToken('profiles', 'full_name', `Sibling Alpha ${RUN}`);
    await purgeByToken('profiles', 'full_name', `Sibling Bravo ${RUN}`);
    await purgeAccountsByToken(RUN);
  });

  test('switching the child switches the whole page', async ({ page }) => {
    test.setTimeout(90_000);
    await signInOwnAccount(page, parent);
    const switcher = page.getByRole('navigation', { name: 'Your children' });

    for (const [index, child] of CHILDREN.entries()) {
      const sibling = CHILDREN[1 - index];
      await switcher.getByRole('link', { name: child.name }).click();
      await expect(page.getByRole('heading', { level: 1, name: child.name })).toBeVisible({
        timeout: 20_000,
      });
      await expect(page.getByText(child.homework).first()).toBeVisible();
      await expect(page.getByText(sibling.homework)).toHaveCount(0);
    }
  });
});
