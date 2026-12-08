/**
 * Runs `public.rls_staff_policy_hygiene_check()` against the RLS test database
 * and compares its findings with KNOWN_FINDINGS.
 *
 * The function (migration `00000000000000_baseline.sql`) lists every
 * table + operation where a role-only policy sits beside a policy that is
 * scoped to the caller's own rows. Permissive policies are OR'ed together, so
 * such a pair needs a decision. It existed without a caller until this suite.
 *
 * - A finding that is not in KNOWN_FINDINGS fails the run: fix the policy or
 *   the migration. Do not add it to the list without a task in the tracker.
 * - A listed finding that no longer occurs fails the run too: remove it from
 *   the list, so the list never hides a pair that comes back later.
 *
 * Read-only: the suite creates no rows. The function is executable by
 * service_role only, so it is called with the harness's service client.
 */

import type { Database } from '@/types/database.types';

import { createServiceClient, describeIfRls } from '../index';

type HygieneRow =
  Database['public']['Functions']['rls_staff_policy_hygiene_check']['Returns'][number];

/** Columns that identify one finding (the clause text is not part of it). */
type PolicyFinding = Pick<HygieneRow, 'tablename' | 'cmd' | 'bare_policy' | 'scoped_sibling'>;

type KnownFinding = PolicyFinding & { reason: string };

const TRACKED = 'tracked in the task tracker (3033)';

/** Findings present when the suite was added (2026-12-07). Shrink only. */
const KNOWN_FINDINGS: readonly KnownFinding[] = [
  {
    tablename: 'drive_files',
    cmd: 'SELECT',
    bare_policy: 'drive_files_select_staff',
    scoped_sibling: 'drive_files_select_student',
    reason: TRACKED,
  },
  {
    tablename: 'profiles',
    cmd: 'SELECT',
    bare_policy: 'profiles_select_staff',
    scoped_sibling: 'profiles_select_own_teacher',
    reason: TRACKED,
  },
  {
    tablename: 'profiles',
    cmd: 'SELECT',
    bare_policy: 'profiles_select_staff',
    scoped_sibling: 'profiles_select_parent',
    reason: TRACKED,
  },
  {
    tablename: 'song_videos',
    cmd: 'SELECT',
    bare_policy: 'song_videos_select_staff',
    scoped_sibling: 'song_videos_select_student',
    reason: TRACKED,
  },
  {
    tablename: 'theoretical_courses',
    cmd: 'SELECT',
    bare_policy: 'tc_select_teacher',
    scoped_sibling: 'tc_select_student',
    reason: TRACKED,
  },
  {
    tablename: 'theoretical_lessons',
    cmd: 'SELECT',
    bare_policy: 'tl_select_teacher',
    scoped_sibling: 'tl_select_student',
    reason: TRACKED,
  },
];

function findingKey(finding: PolicyFinding): string {
  return [finding.tablename, finding.cmd, finding.bare_policy, finding.scoped_sibling].join(' | ');
}

/** Every difference between the function's output and the known list, as a message. */
function compareFindings(
  actual: readonly PolicyFinding[],
  known: readonly PolicyFinding[]
): string[] {
  const actualKeys = new Set(actual.map(findingKey));
  const knownKeys = new Set(known.map(findingKey));
  const unexpected = [...actualKeys]
    .filter((key) => !knownKeys.has(key))
    .map(
      (key) =>
        `new finding: ${key}. Fix the policy or the migration; ` +
        'do not extend KNOWN_FINDINGS without a tracker task.'
    );
  const stale = [...knownKeys]
    .filter((key) => !actualKeys.has(key))
    .map((key) => `no longer occurs: ${key}. Remove it from KNOWN_FINDINGS.`);
  return [...unexpected, ...stale];
}

describe('policy hygiene comparison', () => {
  const listed = KNOWN_FINDINGS[0];
  const other: PolicyFinding = { ...listed, bare_policy: 'some_other_policy' };

  it('reports a finding that is not in the list', () => {
    const problems = compareFindings([listed, other], [listed]);
    expect(problems).toEqual([expect.stringContaining(`new finding: ${findingKey(other)}`)]);
  });

  it('reports a listed finding that no longer occurs', () => {
    const problems = compareFindings([], [listed]);
    expect(problems).toEqual([expect.stringContaining(`no longer occurs: ${findingKey(listed)}`)]);
  });

  it('reports nothing when both sides hold the same findings', () => {
    expect(compareFindings([listed], [listed])).toEqual([]);
  });
});

describeIfRls('rls_staff_policy_hygiene_check', () => {
  it('returns exactly the known findings', async () => {
    const service = createServiceClient();
    const { data, error } = await service.rpc('rls_staff_policy_hygiene_check');

    expect(error).toBeNull();
    expect(compareFindings((data ?? []) as HygieneRow[], KNOWN_FINDINGS)).toEqual([]);
  });
});
