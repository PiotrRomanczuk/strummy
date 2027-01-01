import fs from 'node:fs';
import path from 'node:path';

/**
 * An auth user id is not a profile id.
 *
 * The identity model (migration 20260727110000, "S2"): `profiles.id` is an
 * independent PK, `profiles.user_id` is the auth linkage, and every domain FK
 * — `lessons.teacher_id`, `assignments.student_id`, … — lives in PROFILE-id
 * space. For accounts created before S2 the two ids happen to be equal, which
 * is exactly why `.eq('teacher_id', user.id)` looks correct and passes review:
 * it works for every existing account and returns ZERO ROWS for every new one.
 *
 * Mocked tests cannot see this. The Supabase mock resolves whatever filter it
 * is handed, so all ~3,700 unit tests pass either way; the real-database proof
 * lives in `lib/testing/rls/__tests__/divergent-identity.rls.test.ts`, which
 * covers the DB policy layer. This test covers the other half — application
 * query sites — statically, because there is no cheap way to execute them all.
 *
 * The indirection blind spot this once had is now covered — see
 * OFFENDING_INDIRECT below. It went uncovered for one release too long: on
 * 2026-08-01 a production audit found `getStudentOptions(user.id, …)` and
 * `getAssignmentsList(user.id, …)` across ten pages, which emptied every
 * teacher-facing student picker, made the assignments list unable to return a
 * row for anyone, disabled both AI tools, and hid the Edit affordance on lesson
 * detail so lesson notes could not be written at all. Every one of those files
 * passed this test, because the offending `.eq()` lived one call deeper.
 *
 * Prefer passing `profileId` from `getUserWithRolesSSR()`, which exists so the
 * correct value is also the convenient one.
 *
 * The known offenders were drained by 2026-08; none is accepted any more. The
 * samples below prove that each pattern still finds the mistake it is for:
 * with no offender left in the code, a broken pattern would look like success.
 */

const ROOTS = ['app', 'lib', 'components', 'hooks'] as const;

/** Columns that hold a profiles.id — comparing them to an auth uid is the bug. */
const PROFILE_ID_COLUMNS = ['teacher_id', 'student_id', 'profile_id', 'created_by'] as const;

const OFFENDING_CALL = new RegExp(
  `\\.eq\\(\\s*['"](?:${PROFILE_ID_COLUMNS.join('|')})['"]\\s*,\\s*(?:auth)?[uU]ser\\.id\\s*\\)`,
  'g'
);

/**
 * The INSERT form of the same bug: `teacher_id: user.id` inside an object
 * literal. Previously invisible here, which is how the CSV importer shipped
 * writing lessons with an auth id — every insert was rejected by the
 * `lessons_insert_teacher` policy, which checks the row against
 * current_profile_id(). Filtering silently returns nothing; inserting fails
 * loudly, so this one at least surfaced as an error to the user.
 */
const OFFENDING_INSERT = new RegExp(
  `\\b(?:${PROFILE_ID_COLUMNS.join('|')})\\s*:\\s*(?:auth)?[uU]ser\\.id\\b`,
  'g'
);

/**
 * Handing an auth id to something whose NAME says profile id. This is the
 * indirection case the header warns about — `getUsersList({ userId: user.id })`
 * fed an auth id into a lessons.teacher_id filter one call deeper, and the
 * People page showed an empty roster while /api/users returned four students.
 * Mocked tests cannot catch it (the mock echoes whatever symbol it is given),
 * so naming is the defence and this keeps the naming honest.
 */
const OFFENDING_ALIAS = new RegExp(
  `\\b(?:profileId|teacherId|studentId)\\s*:\\s*(?:auth)?[uU]ser\\.id\\b`,
  'g'
);

/**
 * The JSX form of the alias bug: `<TemplateEdit teacherId={user.id} />`. Same
 * mistake, different punctuation — `=` rather than `:` — so the alias regex
 * above never saw it. Both assignment-template pages shipped this, writing an
 * auth id into `assignment_templates.teacher_id`, whose RLS WITH CHECK compares
 * it to current_profile_id(): rejected outright for a plain teacher, and for an
 * admin it wrote a row that nothing could ever read back.
 */
const OFFENDING_JSX_PROP = new RegExp(
  `\\b(?:profileId|teacherId|studentId)=\\{\\s*(?:auth)?[uU]ser\\.id\\s*\\}`,
  'g'
);

/**
 * Auth id handed to a function that filters a PROFILE-id column with it — the
 * indirection case. Two passes: derive the function names, then flag callers.
 *
 * A function qualifies when its FIRST parameter is used as the value of an
 * `.eq()` whose column expression mentions a profile-id column. That covers the
 * literal form (`.eq('teacher_id', userId)`) and the ternary form
 * (`.eq(asStudent ? 'student_id' : 'teacher_id', userId)`). First-parameter
 * only, deliberately: every real offender in this codebase takes the id first,
 * and widening to all positions bought false positives without finding more.
 *
 * Functions that resolve the column through a variable — `getRecentLessons`
 * does `.eq(ownerColumn, userId)` — cannot be derived this way and are listed
 * in EXTRA_PROFILE_ID_FUNCTIONS by hand.
 */
const EXTRA_PROFILE_ID_FUNCTIONS = [
  'getRecentLessons', // .eq(scopeColumn(viewer), userId)
  'getLessonsBreakdown', // same
] as const;

const DERIVE_PROFILE_ID_FN = new RegExp(
  `export\\s+(?:async\\s+)?function\\s+(\\w+)\\s*\\(\\s*(\\w+)\\s*:`,
  'g'
);

function profileIdFunctionNames(sources: string[]): Set<string> {
  const names = new Set<string>(EXTRA_PROFILE_ID_FUNCTIONS);
  for (const src of sources) {
    for (const [, fnName, firstParam] of src.matchAll(DERIVE_PROFILE_ID_FN)) {
      const usesParamOnProfileColumn = new RegExp(
        `\\.eq\\([^,)]*['"](?:${PROFILE_ID_COLUMNS.join('|')})['"][^,)]*,\\s*${firstParam}\\s*\\)`
      );
      if (usesParamOnProfileColumn.test(src)) names.add(fnName);
    }
  }
  return names;
}

const indirectCallPattern = (fnNames: Set<string>): RegExp =>
  new RegExp(`\\b(?:${[...fnNames].join('|')})\\(\\s*(?:auth)?[uU]ser\\??\\.id\\b`, 'g');

const IGNORED_SEGMENTS = ['node_modules', '__tests__', '.next'];

function sourceFiles(dir: string, acc: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORED_SEGMENTS.includes(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      sourceFiles(full, acc);
    } else if (/\.tsx?$/.test(entry.name) && !/\.(test|spec)\.tsx?$/.test(entry.name)) {
      acc.push(full);
    }
  }
  return acc;
}

const filesOf = (root: string) => sourceFiles(path.join(process.cwd(), root));

/** Every offending expression in one source text. */
const offendersIn = (src: string, indirect: RegExp): string[] =>
  [OFFENDING_CALL, OFFENDING_INSERT, OFFENDING_ALIAS, OFFENDING_JSX_PROP, indirect].flatMap(
    (pattern) => src.match(pattern) ?? []
  );

const FIX_HINT =
  "Resolve the caller's PROFILE id first (loadAuthedProfile / current_profile_id) " +
  'and filter on that — `user.id` is an auth uid and matches nothing post-S2.';

describe('profile-id space (auth uid is not a profile id)', () => {
  const sources = new Map(
    ROOTS.flatMap(filesOf).map((file) => [file, fs.readFileSync(file, 'utf8')] as const)
  );

  // Jest's `expect` takes no message argument, so the assertion compares a
  // report string against '' — a failure then prints the offenders and the fix.
  it('compares no profile-id column to an auth uid', () => {
    const indirect = indirectCallPattern(profileIdFunctionNames([...sources.values()]));
    const found = [...sources].flatMap(([file, src]) =>
      offendersIn(src, indirect).map((code) => `${path.relative(process.cwd(), file)}: ${code}`)
    );
    expect(found.length ? `${found.join('\n')}\n\n${FIX_HINT}` : '').toBe('');
  });

  it.each(ROOTS)('reads the sources under %s/', (root) => {
    expect(filesOf(root).length).toBeGreaterThan(0);
  });

  // hooks/ has no subfolders.
  it.each(['app', 'lib', 'components'])('goes down into the subfolders of %s/', (root) => {
    const depths = filesOf(root).map((file) => path.relative(root, file).split(path.sep).length);
    expect(Math.max(...depths)).toBeGreaterThan(2);
  });

  it('names by hand only functions that still exist', () => {
    const code = [...sources.values()].join('\n');
    for (const name of EXTRA_PROFILE_ID_FUNCTIONS) {
      expect(code).toMatch(new RegExp(`export async function ${name}\\(`));
    }
  });
});

describe('the patterns still find the mistake', () => {
  const HELPERS = `
    export async function listFor(ownerId: string) {
      return db.from('lessons').select('id').eq('teacher_id', ownerId);
    }
    export function eitherSide(personId: string, asStudent: boolean) {
      return query.eq(asStudent ? 'student_id' : 'teacher_id', personId);
    }
    export async function byAccount(accountId: string) {
      return db.from('profiles').select('id').eq('user_id', accountId);
    }`;
  const indirect = indirectCallPattern(profileIdFunctionNames([HELPERS]));

  it.each([
    ['a filter', `.eq('teacher_id', user.id)`],
    ['a filter over several lines', `.eq(\n  "created_by",\n  authUser.id\n)`],
    ['an inserted row', `.insert({ student_id: user.id, title })`],
    ['a filter on profile_id', `.eq('profile_id', user.id)`],
    ['an argument named as a profile id', `load({ profileId: user.id })`],
    ['an argument named as a teacher id', `load({ teacherId: user.id })`],
    ['an argument named as a student id', `load({ studentId: authUser.id })`],
    ['a component prop', `<TemplateEdit teacherId={user.id} />`],
    ['a helper that filters on its first parameter', `await listFor(user.id)`],
    ['a helper that picks the column', `eitherSide(user?.id, true)`],
    ['a helper listed by hand', `getRecentLessons(user.id)`],
  ])('%s', (_case, code) => {
    expect(offendersIn(code, indirect)).toHaveLength(1);
  });

  it.each([
    ['a filter on the profile id', `.eq('teacher_id', profileId)`],
    ['the account column', `.eq('user_id', user.id)`],
    ['a helper that filters on the account', `byAccount(user.id)`],
    ['an argument named as an account id', `load({ userId: user.id })`],
  ])('and leaves alone %s', (_case, code) => {
    expect(offendersIn(code, indirect)).toEqual([]);
  });
});
