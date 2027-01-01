import { TEST_CREDENTIALS } from './auth';
import { adminClient } from './seed-ids';

/**
 * Signs the E2E student in once, so the account counts as claimed. The
 * teacher's dashboard says "no practice logged" only about students who can log
 * practice; the others get an invitation there. On a fresh stack (CI) the role
 * account exists, but no spec may have signed in to it yet.
 */
export async function claimStudentAccount(): Promise<void> {
  // A client of its own: after the sign-in it carries the student's session.
  const { error } = await adminClient().auth.signInWithPassword(TEST_CREDENTIALS.student);
  if (error) throw new Error(`claim the student account: ${error.message}`);
}
