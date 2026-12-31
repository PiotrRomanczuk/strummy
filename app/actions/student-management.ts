'use server';

import { createShadowStudent } from '@/lib/services/import-utils';
import { ACTION_FORBIDDEN, runAction } from '@/lib/auth/action-auth';

/** Callers read `{ success, error }`; a non-teacher keeps the old "Unauthorized". */
const refused = (error: string) => ({
  success: false as const,
  error: error === ACTION_FORBIDDEN ? 'Unauthorized' : error,
});

/** A teacher adds a placeholder (shadow) student. No caller in the UI today. */
export async function createStudentProfile(email: string, firstName: string, lastName: string) {
  return runAction(
    { name: 'createStudentProfile', roles: ['teacher'], write: true },
    () => createShadowStudent(email, firstName, lastName),
    refused
  );
}
