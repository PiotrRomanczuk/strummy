/**
 * A signed-out caller (`anon`, the role behind the public API key) gets no row
 * from any table or view of `public`. Read from the catalog instead of tried
 * table by table, so a table, partition, policy or view that a later migration
 * adds is covered at once, whether or not it holds rows:
 *
 *   - anon is an ordinary role: it does not bypass RLS and is a member of no
 *     other role,
 *   - every table and partition has row level security on,
 *   - no policy applies to anon, by name or through PUBLIC. Together with the
 *     two points above that leaves it no row to read or to write,
 *   - every view that anon or a signed-in user can use has `security_invoker`,
 *     so the policies of the tables behind it decide. The views that run with
 *     their owner's rights instead are a fixed list, closed to anon,
 *   - the tables with a grant to anon are a fixed list that only shrinks.
 *
 * ## Running this suite
 * Needs RLS_TEST_DB_URL (`lib/testing/rls/catalog.ts`) and is skipped, with the
 * reason in its title, only when that is unset. It reads the catalog and
 * creates no rows.
 */

import { querySync, readRlsDbUrl } from './catalog';

const url = readRlsDbUrl();
const describeWithDb = url ? describe : describe.skip;
const title = 'signed-out callers (anon) get no row from a table or view of public';

type AnonRole = { superuser: boolean; bypass_rls: boolean; member_of: string[] };
type TableRow = { name: string; rls: boolean; granted: boolean };
type PolicyRow = { name: string; roles: string[] };
type ViewRow = { name: string; anon: boolean; usable: boolean; invoker: boolean };

const ANON_ROLE_SQL = `
  select r.rolsuper as superuser, r.rolbypassrls as bypass_rls,
         array(select m.roleid::regrole::text from pg_auth_members m where m.member = r.oid)
           as member_of
    from pg_roles r
   where r.rolname = 'anon'`;

// Partitions are tables of their own: the policies of the parent do not apply
// to a query aimed at one. A foreign table ('f') cannot have RLS, so one in
// `public` is reported too. `granted`: any privilege, on the table or on a
// column, given to anon itself or to PUBLIC.
const TABLES_SQL = `
  select c.relname as name, c.relrowsecurity as rls,
         has_any_column_privilege('anon', c.oid, 'select, insert, update, references')
           or has_table_privilege('anon', c.oid, 'delete, truncate, trigger') as granted
    from pg_class c
   where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'f')
   order by c.relname`;

const POLICIES_SQL = `
  select format('%s: %s', tablename, policyname) as name, roles::text[] as roles
    from pg_policies
   where schemaname = 'public'
   order by 1`;

// A materialized view ('m') cannot have security_invoker: it has to stay closed.
const VIEWS_SQL = `
  select c.relname as name,
         has_any_column_privilege('anon', c.oid, 'select, insert, update')
           or has_table_privilege('anon', c.oid, 'delete') as anon,
         exists (select 1 from unnest(array['anon', 'authenticated']) as role
                  where has_any_column_privilege(role, c.oid, 'select, insert, update')
                     or has_table_privilege(role, c.oid, 'delete')) as usable,
         coalesce((select option_value::boolean from pg_options_to_table(c.reloptions)
                    where option_name = 'security_invoker'), false) as invoker
    from pg_class c
   where c.relnamespace = 'public'::regnamespace and c.relkind in ('v', 'm')
   order by c.relname`;

/**
 * Tables that carry a grant to anon from the time every new table got one
 * (until migration 20261215090000); RLS is what closes them. Shrink only: a new
 * table needs no entry, its migration grants anon nothing
 * (docs/BACKEND_STANDARDS.md, rule 17).
 *
 * One string, not an array of names: the gate `rls-untested-objects` counts a
 * quoted table name in a suite as a test of that table, and this is none.
 */
const TABLES_GRANTED_TO_ANON = `
  agent_execution_logs ai_conversations ai_generations ai_messages ai_prompt_templates
  ai_usage_stats ai_workflow_runs api_keys apple_shortcut_song_import_log assignment_history
  assignment_templates assignments audit_log auth_events auth_rate_limits billing_customers
  billing_settings chord_quiz_attempts chord_srs content_post_metrics content_posts
  fretboard_presets hashtag_sets in_app_notifications lesson_credit_entries lesson_history
  lesson_packages lesson_songs lesson_transcripts lessons notification_log
  notification_preferences notification_queue package_purchases practice_sessions profiles
  skills song_analyses song_analysis_sources song_card_reviews song_of_the_week song_requests
  song_sections song_segments song_status_history song_suggestions song_transcriptions songs
  student_feature_access student_repertoire student_skills sync_conflicts system_logs
  task_management teacher_settings theoretical_course_access theoretical_courses
  theoretical_lessons user_history user_integrations user_preferences user_roles
  webhook_subscriptions
`;

/** Partitions of audit_log: 2026 and the default one. Later months are created without a grant. */
const PARTITIONS_GRANTED_TO_ANON = [
  ...Array.from({ length: 12 }, (_, i) => `audit_log_2026_${String(i + 1).padStart(2, '0')}`),
  'audit_log_default',
];

const GRANTED_TO_ANON = [
  ...TABLES_GRANTED_TO_ANON.trim().split(/\s+/),
  ...PARTITIONS_GRANTED_TO_ANON,
];

/**
 * Views that run with their owner's rights on purpose: the WHERE of the view is
 * the access rule, so each one needs a suite of its own that proves it.
 * `teacher_cards` shows a student four columns of a teacher whose profile they
 * may not read (lib/testing/rls/teacher-cards.rls.test.ts). Signed-in users only.
 */
const OWNER_RIGHTS_VIEWS = ['teacher_cards'];

const namesOf = (rows: ReadonlyArray<{ name: string }>): string[] => rows.map((row) => row.name);

// Each "none of them" below first shows that the query finds the opposite case:
// an inventory that came back empty must not pass.
describeWithDb(url ? title : `${title} — RLS_TEST_DB_URL unset`, () => {
  let tables: TableRow[] = [];
  let policies: PolicyRow[] = [];
  let views: ViewRow[] = [];

  beforeAll(() => {
    tables = querySync<TableRow>(TABLES_SQL);
    policies = querySync<PolicyRow>(POLICIES_SQL);
    views = querySync<ViewRow>(VIEWS_SQL);
  });

  it('gives anon no way around RLS: no superuser, no bypass, member of no other role', () => {
    expect(querySync<AnonRole>(ANON_ROLE_SQL)).toEqual([
      { superuser: false, bypass_rls: false, member_of: [] },
    ]);
  });

  it('has row level security on every table and partition', () => {
    expect(namesOf(tables.filter((table) => table.rls))).not.toEqual([]);
    expect(namesOf(tables.filter((table) => !table.rls))).toEqual([]);
  });

  it('has no policy for anon or for every role (PUBLIC)', () => {
    const appliedTo = (role: string) => namesOf(policies.filter((p) => p.roles.includes(role)));

    expect(appliedTo('authenticated')).not.toEqual([]);
    expect([...appliedTo('anon'), ...appliedTo('public')]).toEqual([]);
  });

  it("runs every view that anon or a signed-in user can use with its reader's rights, except the listed ones", () => {
    const usable = views.filter((view) => view.usable);

    expect(namesOf(usable.filter((view) => view.invoker))).not.toEqual([]);
    const ownerRights = usable.filter((view) => !view.invoker);
    expect(namesOf(ownerRights)).toEqual(OWNER_RIGHTS_VIEWS);
    expect(namesOf(ownerRights.filter((view) => view.anon))).toEqual([]);
  });

  it('grants anon nothing on a table outside the list, and the list has no stale entry', () => {
    const granted = namesOf(tables.filter((table) => table.granted));
    const added = granted.filter((name) => !GRANTED_TO_ANON.includes(name));
    const gone = GRANTED_TO_ANON.filter((name) => !granted.includes(name));

    expect([
      ...added.map((name) => `${name}: new grant to anon. Revoke it; the list only shrinks.`),
      ...gone.map((name) => `${name}: no grant to anon any more. Take it off the list.`),
    ]).toEqual([]);
  });
});
