import { test, expect, type Page } from '../../fixtures';
import { purgeAccountsByToken, purgeByToken } from '../../helpers/purge';
import { adminClient, getTeacherId } from '../../helpers/seed-ids';

/**
 * Two families, one parent each (#2729, covers #1103, #1108, #1111). Parent A
 * must see only their own child, even when the URL names family B's child:
 * the dashboard and billing take `?child=`, and the teacher's student page is
 * addressed by id. Throwaway accounts, so the shared role accounts stay as is.
 */
const RUN = Date.now();
// Not "E2E …": the global teardown deletes profiles whose full_name starts with E2E.
const PASSPHRASE = ['Fam', String(RUN), 'Aa1!'].join('-');
const CHILD_A = `Flow Family Alpha ${RUN}`;
const CHILD_B = `Flow Family Bravo ${RUN}`;
const HOMEWORK_B = `Flow Bravo Homework ${RUN}`;
const emailOf = (tag: string) => `e2e.family.${tag}.${RUN}@dev.local`;

async function signIn(page: Page, email: string) {
  await page.goto('/sign-in', { waitUntil: 'domcontentloaded' });
  await page.locator('[data-testid="signin-email"]').fill(email);
  await page.locator('[data-testid="signin-password"]').fill(PASSPHRASE);
  await page.locator('[data-testid="signin-button"]').click();
  await page.waitForURL(/\/dashboard/, { timeout: 30_000 });
}

test.describe('Parent sees only their own family', { tag: ['@parent', '@permissions'] }, () => {
  let childBId: string;

  test.beforeAll(async () => {
    const db = adminClient();
    const children: Record<string, string> = {};
    for (const [tag, childName] of [
      ['a', CHILD_A],
      ['b', CHILD_B],
    ] as const) {
      const { data: created, error } = await db.auth.admin.createUser({
        email: emailOf(tag),
        password: PASSPHRASE,
        email_confirm: true,
        user_metadata: { full_name: `Flow Parent ${tag} ${RUN}` },
      });
      if (error || !created.user) throw new Error(`createUser failed: ${error?.message}`);
      const { data: parent } = await db
        .from('profiles')
        .update({ is_parent: true, onboarding_completed: true })
        .eq('user_id', created.user.id)
        .select('id')
        .single();
      const { data: child, error: childError } = await db
        .from('profiles')
        .insert({ full_name: childName, is_student: true, is_shadow: true, parent_id: parent!.id })
        .select('id')
        .single();
      if (childError || !child) throw new Error(`child seed failed: ${childError?.message}`);
      children[tag] = child.id;
    }
    childBId = children.b;
    const { error: hwError } = await db.from('assignments').insert({
      teacher_id: await getTeacherId(db),
      student_id: childBId,
      title: HOMEWORK_B,
      status: 'not_started',
    });
    if (hwError) throw new Error(`homework seed failed: ${hwError.message}`);
  });

  test.afterAll(async () => {
    await purgeByToken('assignments', 'title', RUN);
    // Children first: a parent cannot go while a child still points at it.
    await purgeByToken('profiles', 'full_name', RUN);
    await purgeAccountsByToken(RUN);
  });

  test("the dashboard ignores a ?child= that is another family's child", async ({ page }) => {
    test.setTimeout(60_000);
    await signIn(page, emailOf('a'));
    await page.goto(`/dashboard?child=${childBId}`);
    await expect(page.getByRole('heading', { level: 1, name: CHILD_A })).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.getByText(CHILD_B)).toHaveCount(0);
    await expect(page.getByText(HOMEWORK_B)).toHaveCount(0);
  });

  test("billing ignores a ?child= that is another family's child", async ({ page }) => {
    test.setTimeout(60_000);
    await signIn(page, emailOf('a'));
    await page.goto(`/dashboard/billing?child=${childBId}`);
    await page.waitForLoadState('networkidle');
    await expect(page.getByText(CHILD_B)).toHaveCount(0);
    await expect(page.getByText(CHILD_A).first()).toBeVisible({ timeout: 20_000 });
  });

  test("the teacher's student page does not open for a parent", async ({ page }) => {
    test.setTimeout(60_000);
    await signIn(page, emailOf('a'));
    await page.goto(`/dashboard/users/${childBId}`);
    await page.waitForLoadState('networkidle');
    await expect(page.getByText(CHILD_B)).toHaveCount(0);
    await expect(page.getByText(HOMEWORK_B)).toHaveCount(0);
  });
});
