import type { TwoTeacherFixture } from './seedTwoTeachers';

/**
 * A suite's `afterAll`: runs `first`, the fixture's cleanup and the deletion of
 * the extra accounts, every step even when one fails, then throws what failed.
 */
export async function cleanUpAll(
  fx: TwoTeacherFixture,
  users: ({ userId: string } | undefined)[],
  first: () => Promise<void> = async () => {}
): Promise<void> {
  const deleteAccounts = users.map((user) => async () => {
    if (!user) return;
    const { error } = await fx.service.auth.admin.deleteUser(user.userId);
    if (error) throw new Error(`deleteUser ${user.userId}: ${error.message}`);
  });
  const failures: string[] = [];
  for (const step of [first, fx.cleanup, ...deleteAccounts]) {
    try {
      await step();
    } catch (error) {
      failures.push(error instanceof Error ? error.message : String(error));
    }
  }
  if (failures.length > 0) throw new Error(`cleanup failed:\n${failures.join('\n')}`);
}
