import crypto from 'node:crypto';

import type { Page } from '@playwright/test';
import type { SupabaseClient } from '@supabase/supabase-js';

import { test, expect } from '../../fixtures';
import { adminClient, getTeacherId } from '../../helpers/seed-ids';

/**
 * A teacher never sees another teacher's student work in the app — @security.
 *
 * No mocks: the running app, the dev stack, real sessions. The seeded teacher
 * gives a lesson and homework to a student of their own; a second, throwaway
 * teacher with a student of their own signs in through the form and tries the
 * pages a link or a guessed id would open. Lessons and assignments are read
 * with the caller's session, so RLS (#1197, #1239, #1258, #1261) is what
 * answers; the roster is `teacher_students` (#1258). The control test proves
 * the same pages do show the data to its own teacher.
 *
 * Not asserted: the other teacher can still open the student's profile page
 * (every teacher reads every profile — known gap, pinned in
 * lib/testing/rls/__tests__/core-tables.rls.test.ts).
 */

/** One run of the group. `--repeat-each` runs the group again in the same worker. */
type Run = {
  // Not "E2E …": the global teardown deletes profiles by that name prefix mid-run.
  names: { foreignStudent: string; ownStudent: string; lesson: string; homework: string };
  otherEmail: string;
  ids: {
    otherAuth: string;
    foreignStudent: string;
    ownStudent: string;
    lesson: string;
    homework: string;
  };
};
const runs = new Map<number, Run>();
const current = (): Run => {
  const run = runs.get(test.info().repeatEachIndex);
  if (!run) throw new Error('beforeAll did not seed this run');
  return run;
};
// Throwaway account deleted after the run; built at runtime, not a credential.
const OTHER_PASSPHRASE = ['Iso', crypto.randomBytes(12).toString('hex'), 'Aa1!'].join('-');

async function insertId(db: SupabaseClient, table: string, row: Record<string, unknown>) {
  const { data, error } = await db.from(table).insert(row).select('id').single();
  if (error || !data) throw new Error(`seed ${table} failed: ${error?.message}`);
  return data.id as string;
}

async function seedRun(token: string): Promise<Run> {
  const db = adminClient();
  const teacherId = await getTeacherId(db);
  const names = {
    foreignStudent: `Flow Iso Student ${token}`,
    ownStudent: `Flow Iso Own Student ${token}`,
    lesson: `Flow Iso Lesson ${token}`,
    homework: `Flow Iso Homework ${token}`,
  };
  const run: Run = {
    names,
    otherEmail: `flow.iso.teacher.${token}@dev.local`,
    ids: { otherAuth: '', foreignStudent: '', ownStudent: '', lesson: '', homework: '' },
  };
  const student = (full_name: string) =>
    insertId(db, 'profiles', { full_name, is_student: true, is_shadow: true });
  const when = '2031-06-03T15:00:00Z';

  run.ids.foreignStudent = await student(names.foreignStudent);
  run.ids.lesson = await insertId(db, 'lessons', {
    teacher_id: teacherId,
    student_id: run.ids.foreignStudent,
    title: names.lesson,
    scheduled_at: when,
  });
  run.ids.homework = await insertId(db, 'assignments', {
    teacher_id: teacherId,
    student_id: run.ids.foreignStudent,
    title: names.homework,
  });

  const { data: created, error } = await db.auth.admin.createUser({
    email: run.otherEmail,
    password: OTHER_PASSPHRASE,
    email_confirm: true,
  });
  if (error || !created.user) throw new Error(`createUser failed: ${error?.message}`);
  run.ids.otherAuth = created.user.id;
  const { data: other, error: roleError } = await db
    .from('profiles')
    .update({
      full_name: `Flow Iso Teacher ${token}`,
      is_teacher: true,
      is_development: false,
      onboarding_completed: true,
    })
    .eq('user_id', run.ids.otherAuth)
    .select('id')
    .single();
  if (roleError || !other) throw new Error(`teacher profile failed: ${roleError?.message}`);
  run.ids.ownStudent = await student(names.ownStudent);
  // The lesson makes the own student theirs (teacher_student_links trigger).
  await insertId(db, 'lessons', {
    teacher_id: other.id,
    student_id: run.ids.ownStudent,
    title: `Flow Iso Own Lesson ${token}`,
    scheduled_at: when,
  });
  return run;
}

async function deleteRun(run: Run | undefined): Promise<void> {
  if (!run) return;
  const db = adminClient();
  if (run.ids.homework) await db.from('assignments').delete().eq('id', run.ids.homework);
  // Lessons and links cascade with the student profiles; the teacher's profile with the account.
  for (const id of [run.ids.foreignStudent, run.ids.ownStudent]) {
    if (id) await db.from('profiles').delete().eq('id', id);
  }
  if (run.ids.otherAuth) await db.auth.admin.deleteUser(run.ids.otherAuth);
}

async function signInAsOtherTeacher(page: Page): Promise<void> {
  await page.goto('/sign-in', { waitUntil: 'domcontentloaded' });
  await page.locator('[data-testid="signin-email"]').fill(current().otherEmail);
  await page.locator('[data-testid="signin-password"]').fill(OTHER_PASSPHRASE);
  await page.locator('[data-testid="signin-button"]').click();
  await page.waitForURL(/\/dashboard/, { timeout: 45_000 });
}

test.describe('Teacher isolation in the app', { tag: ['@security', '@cross-role'] }, () => {
  test.describe.configure({ mode: 'serial' });

  test.beforeAll(async ({}, testInfo) => {
    const token = `${Date.now()}-${testInfo.repeatEachIndex}`;
    runs.set(testInfo.repeatEachIndex, await seedRun(token));
  });

  test.afterAll(async ({}, testInfo) => {
    await deleteRun(runs.get(testInfo.repeatEachIndex));
    runs.delete(testInfo.repeatEachIndex);
  });

  test("the student's own teacher sees the lesson and the homework (control)", async ({
    page,
    loginAs,
  }) => {
    test.setTimeout(90_000);
    const { names, ids } = current();
    await loginAs('teacher');
    await page.goto(`/dashboard/lessons/${ids.lesson}`);
    await expect(page.getByText(names.lesson).filter({ visible: true }).first()).toBeVisible({
      timeout: 30_000,
    });
    await page.goto(`/dashboard/assignments/${ids.homework}`);
    await expect(page.getByText(names.homework).filter({ visible: true }).first()).toBeVisible({
      timeout: 30_000,
    });
  });

  test('another teacher gets a 404 for that lesson and that homework, by direct link', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const { names, ids } = current();
    await signInAsOtherTeacher(page);
    // Each route answers with its own not-found screen: design v2 gave the
    // lesson one its own wording ("No such lesson"), the homework one is the
    // dashboard's generic 404. Both are `notFound()` — same status, no data.
    for (const [path, notFound] of [
      [`/dashboard/lessons/${ids.lesson}`, page.getByRole('heading', { name: 'No such lesson' })],
      [`/dashboard/assignments/${ids.homework}`, page.getByText(/404/).first()],
    ] as const) {
      await page.goto(path);
      await expect(notFound).toBeVisible({ timeout: 30_000 });
      await expect(page.getByText(names.lesson)).toHaveCount(0);
      await expect(page.getByText(names.homework)).toHaveCount(0);
    }
  });

  test("another teacher's student list shows their own student, never the other teacher's", async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const { names } = current();
    await signInAsOtherTeacher(page);
    await page.goto('/dashboard/users');
    await expect(page.getByText(names.ownStudent).filter({ visible: true }).first()).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByText(names.foreignStudent)).toHaveCount(0);
  });
});
