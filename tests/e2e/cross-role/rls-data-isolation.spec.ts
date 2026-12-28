import { test, expect } from '../../fixtures';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { assertNotDeployedRun } from '../../helpers/deployed-target';
import { assertNotProduction } from '../../helpers/prod-guard';

/**
 * RLS Cross-Read Data Isolation — security hard gate for the v1 self-host launch.
 *
 * Proves, against the REAL PostgREST `/rest/v1/` layer (NO mocks, NO UI), that an
 * authenticated student CANNOT read another student's private rows. This is the
 * launch gate phrased in the plan as "student A can't read student B" — verified
 * with real JWTs issued by GoTrue, not by navigating the app.
 *
 * Hermetic: provisions its own two students + a teacher + a private row per
 * student-scoped table via the service role, signs both students in for real
 * access tokens, asserts isolation on every table, then tears everything down.
 * Runs against any non-production stack (local, dev, CI) given URL + anon +
 * service-role keys; skips cleanly when those are absent, refuses production.
 */

const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_LOCAL_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const ANON_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_LOCAL_ANON_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  '';
const SERVICE_ROLE_KEY =
  process.env.SUPABASE_LOCAL_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';

const READY = Boolean(SUPABASE_URL && ANON_KEY && SERVICE_ROLE_KEY);

// Strong, throwaway password for the ephemeral test accounts.
const PASSWORD = 'Rls-Cross-Read-Iso-123!';
// Unique per run so a prior run's incomplete teardown can't collide.
const RUN = `rls-iso-${Date.now()}`;

/**
 * Student-scoped tables and the column that ties a row to its owning student.
 * `profiles` is owner-keyed by `id`; a student sees their own row AND — per the
 * `profiles_select_own_teacher` policy (2026-07-15) — the profile of a teacher who
 * teaches them. The rest are keyed by `student_id` and are strictly self-scoped.
 */
const SCOPED_TABLES = [
  { table: 'lessons', ownerCol: 'student_id' },
  { table: 'assignments', ownerCol: 'student_id' },
  { table: 'practice_sessions', ownerCol: 'student_id' },
  // `student_song_progress` was dropped (20260719000002); `student_repertoire`
  // superseded it and is where per-student song rows live now.
  { table: 'student_repertoire', ownerCol: 'student_id' },
  { table: 'profiles', ownerCol: 'id' },
] as const;

function serviceClient(): SupabaseClient {
  // The header's "runs against any stack" predates the prod guard: this spec
  // creates auth users and seeds private rows, so production is refused.
  assertNotDeployedRun('seed RLS isolation fixtures');
  assertNotProduction(SUPABASE_URL, 'seed RLS isolation fixtures');
  return createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/**
 * Creates the auth user and returns BOTH ids.
 *
 * These are not the same value. Migration 20260727110000 ("S2") mints the
 * profile with `id = gen_random_uuid()`, independent of `auth.users.id`, and
 * links them via `profiles.user_id`. Using the auth id as a profile id — as
 * this helper used to — makes `.eq('id', authId)` match zero rows (silently,
 * since a 0-row UPDATE is not an error) and then violates
 * `lessons_student_id_fkey` at seed time.
 */
async function createStudent(
  admin: SupabaseClient,
  label: string
): Promise<{ id: string; authId: string; email: string }> {
  const email = `${RUN}-${label}@example.test`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: PASSWORD,
    email_confirm: true,
    user_metadata: { first_name: 'RLS', last_name: label },
  });
  if (error || !data.user) throw new Error(`createUser(${label}) failed: ${error?.message}`);
  const authId = data.user.id;

  // The handle_new_user trigger creates the profile row (with user_id set, which
  // the ck_shadow_user_id constraint requires). Look it up BY user_id — its own
  // id is a fresh uuid, not authId.
  const { data: profile, error: pErr } = await admin
    .from('profiles')
    .select('id')
    .eq('user_id', authId)
    .single();
  if (pErr || !profile?.id) {
    throw new Error(`profile lookup(${label}) failed: ${pErr?.message ?? 'no profile for user'}`);
  }
  const id = profile.id as string;

  // Only flip the role flags — don't re-insert, or we'd null trigger-set
  // columns and trip that constraint.
  const isTeacher = label === 'teacher';
  const { error: upErr } = await admin
    .from('profiles')
    .update({ is_admin: false, is_teacher: isTeacher, is_student: !isTeacher })
    .eq('id', id);
  if (upErr) throw new Error(`profile role update(${label}) failed: ${upErr.message}`);
  return { id, authId, email };
}

/** Seed one private row per student-scoped table for the given student. */
async function seedPrivateRows(
  admin: SupabaseClient,
  studentId: string,
  teacherId: string,
  songId: string | null
): Promise<void> {
  const now = new Date().toISOString();

  const { error: lErr } = await admin.from('lessons').insert({
    teacher_id: teacherId,
    student_id: studentId,
    title: `${RUN} lesson`,
    scheduled_at: now,
    status: 'SCHEDULED',
  });
  if (lErr) throw new Error(`seed lessons failed: ${lErr.message}`);

  const { error: aErr } = await admin.from('assignments').insert({
    title: `${RUN} assignment`,
    teacher_id: teacherId,
    student_id: studentId,
  });
  if (aErr) throw new Error(`seed assignments failed: ${aErr.message}`);

  const { error: pErr } = await admin.from('practice_sessions').insert({
    student_id: studentId,
    duration_minutes: 30,
  });
  if (pErr) throw new Error(`seed practice_sessions failed: ${pErr.message}`);

  if (songId) {
    const { error: spErr } = await admin
      .from('student_repertoire')
      .insert({ student_id: studentId, song_id: songId });
    if (spErr) throw new Error(`seed student_repertoire failed: ${spErr.message}`);
  }
}

test.describe.configure({ mode: 'serial' });

test.describe(
  'RLS cross-read data isolation',
  { tag: ['@cross-role', '@rls', '@security'] },
  () => {
    let admin: SupabaseClient;
    /** `id` is the PROFILE id (FK target); `authId` is the auth.users id. */
    type Actor = { id: string; authId: string; email: string };
    let studentA: Actor;
    let studentB: Actor;
    let teacher: Actor;
    let songId: string | null = null;

    // Authenticated client acting AS student A (real GoTrue access token).
    let asStudentA: SupabaseClient;

    test.beforeAll(async () => {
      test.skip(
        !READY,
        'Supabase URL + anon + service-role keys required (set NEXT_PUBLIC_SUPABASE_LOCAL_* / SUPABASE_LOCAL_SERVICE_ROLE_KEY).'
      );

      admin = serviceClient();

      // A song is needed for student_repertoire (song_id NOT NULL).
      const { data: song } = await admin
        .from('songs')
        .select('id')
        .is('deleted_at', null)
        .order('created_at')
        .limit(1)
        .maybeSingle();
      songId = song?.id ?? null;
      if (!songId) {
        const { data: created } = await admin
          .from('songs')
          .insert({ title: `${RUN} song`, author: 'RLS Test', level: 'beginner' })
          .select('id')
          .maybeSingle();
        songId = created?.id ?? null;
      }

      teacher = await createStudent(admin, 'teacher');
      studentA = await createStudent(admin, 'a');
      studentB = await createStudent(admin, 'b');

      await seedPrivateRows(admin, studentA.id, teacher.id, songId);
      await seedPrivateRows(admin, studentB.id, teacher.id, songId);

      // Sign in as student A for real — this issues a GoTrue JWT and every
      // subsequent query goes through PostgREST as the authenticated student.
      asStudentA = createClient(SUPABASE_URL, ANON_KEY, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data: signIn, error: signInErr } = await asStudentA.auth.signInWithPassword({
        email: studentA.email,
        password: PASSWORD,
      });
      if (signInErr || signIn.user?.id !== studentA.authId) {
        throw new Error(`student A sign-in failed: ${signInErr?.message ?? 'id mismatch'}`);
      }
    });

    test.afterAll(async () => {
      if (!READY || !admin) return;
      // Deleting a profile cascades its seeded child rows (student_id → profiles
      // ON DELETE CASCADE), but does NOT cascade to auth.users — so remove both,
      // and sweep by the `rls-iso-` prefix to also clear any orphans a prior
      // failed run left behind. Best-effort.
      await admin.from('profiles').delete().like('email', 'rls-iso-%');
      await admin.from('songs').delete().like('title', 'rls-iso-%');
      try {
        // Page through every user: a single 200-user page let orphans past the
        // first page survive forever. `User.id` is the auth id (there is no
        // `authId` on it — that typo leaked 3 auth users per run).
        const PER_PAGE = 200;
        for (let page = 1; ; page++) {
          const { data: list } = await admin.auth.admin.listUsers({ page, perPage: PER_PAGE });
          const users = list?.users ?? [];
          for (const u of users) {
            if (u.email?.startsWith('rls-iso-')) {
              await admin.auth.admin.deleteUser(u.id).catch(() => {});
            }
          }
          if (users.length < PER_PAGE) break;
        }
      } catch {
        /* best-effort teardown */
      }
    });

    test('setup sanity: service role can see student B private rows (so empty ≠ missing data)', async () => {
      for (const { table, ownerCol } of SCOPED_TABLES) {
        if (table === 'student_repertoire' && !songId) continue;
        const { data, error } = await admin.from(table).select('id').eq(ownerCol, studentB.id);
        expect(error, `service-role read of ${table} errored`).toBeNull();
        expect(
          (data ?? []).length,
          `expected ≥1 seeded ${table} row for student B (service role)`
        ).toBeGreaterThanOrEqual(1);
      }
    });

    for (const { table, ownerCol } of SCOPED_TABLES) {
      test(`student A cannot read student B's ${table}`, async () => {
        if (table === 'student_repertoire' && !songId) {
          test.skip(true, 'no song available to seed student_repertoire');
        }
        const { data, error } = await asStudentA.from(table).select('*').eq(ownerCol, studentB.id);
        // RLS silently filters rather than erroring — a clean read returning zero rows.
        expect(error, `${table} read errored for student A`).toBeNull();
        expect(data, `student A leaked student B's ${table} rows`).toEqual([]);
      });

      test(`student A's own ${table} read returns only permitted rows (no leak of B)`, async () => {
        if (table === 'student_repertoire' && !songId) {
          test.skip(true, 'no song available to seed student_repertoire');
        }
        // Unfiltered read: whatever the student can see must contain none of B's rows
        // and (positive control) must include their own seeded row.
        const { data, error } = await asStudentA.from(table).select(ownerCol);
        expect(error, `${table} unfiltered read errored for student A`).toBeNull();
        const rows = (data ?? []) as Array<Record<string, string>>;
        const ownerIds = rows.map((r) => r[ownerCol]);

        // The security invariant: student A must NEVER see student B's rows.
        expect(ownerIds, `student A leaked a row owned by student B in ${table}`).not.toContain(
          studentB.id
        );
        // Positive control: student A must see their own seeded row.
        expect(
          ownerIds.some((id) => id === studentA.id),
          `expected student A to see their own seeded ${table} row (positive control)`
        ).toBe(true);
        // Every visible owner must be in the permitted set. For the strictly self-scoped
        // tables that's just student A. `profiles` is the documented exception: the
        // `profiles_select_own_teacher` policy (2026-07-15) intentionally lets a student read
        // the profile of a teacher who teaches them, so A's own teacher is permitted too.
        const permittedOwners =
          table === 'profiles' ? new Set([studentA.id, teacher.id]) : new Set([studentA.id]);
        const unexpectedOwners = ownerIds.filter((id) => !permittedOwners.has(id));
        expect(
          unexpectedOwners,
          `student A saw ${table} rows owned by someone other than themselves${
            table === 'profiles' ? ' or their teacher' : ''
          }`
        ).toEqual([]);
      });
    }
  }
);
