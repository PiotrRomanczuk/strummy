# CI scripts

_updated 2026-12-16 (added the release scripts) — the map; each script's header is the source of truth._

| Script                                                  | Called by                                               | What it does                                                                                                                                         |
| ------------------------------------------------------- | ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `check-structure.sh`                                    | `npm run check:structure`, `ci.yml`                     | Structural drift checks C1–C25 against `.structure-baseline` (`.claude/rules/structure.md`)                                                          |
| `check-lint-baseline.mjs`                               | `npm run check:lint-baseline`, `ci.yml`                 | Lint warning ratchet: fails when a rule has more warnings than `.lint-baseline.json`; `--update-baseline` only lowers it                             |
| _(rule in `eslint.config.mjs`, `project/lib-layering`)_ | `npm run lint`, counted by `check-lint-baseline.mjs`    | `no-restricted-imports` warning for `lib/**` importing `@/app` or `@/components` (S11); a new rule gets its own key in `.lint-baseline.json` by hand |
| `check-gates.mjs`, `gates/`                             | `npm run check:gates`, `ci.yml`                         | Backend gates ratchet: runs every `gates/*.gate.mjs`, fails when one has more violations than its `<id>.baseline.json`                               |
| `lighthouse-ci.sh`                                      | `ci.yml` (`extended-ci` label), `npm run lighthouse:ci` | Lighthouse against a URL with thresholds                                                                                                             |
| `lighthouse-audit.sh`, `lighthouse-prod-audit.sh`       | `npm run lighthouse`, `npm run lighthouse:prod`         | Local Lighthouse runs (dev server / production build)                                                                                                |
| `nightly-e2e-report.mjs`, `nightly-e2e-issue.sh`        | `nightly-e2e.yml`                                       | Turn the nightly Playwright reports into one triage report and one reused GitHub issue                                                               |
| `run-bruno.sh`                                          | `e2e.yml` (`extended-ci`), `npm run test:bruno`         | Bruno API collection against an env (`--get-only` never mutates)                                                                                     |
| `quality-check.sh`, `deploy-check.sh`                   | `npm run quality`, `npm run deploy:check`               | Older all-in-one local checks; the real gates are `npm run lint && npm run typecheck && npm test`                                                    |
| `check-workflow-runners.mjs`                            | `npm run check:workflow-runners`, `ci.yml`              | Cost guard: every `runs-on` is a standard x64 `ubuntu-*` label or a `self-hosted` set; tests in `lib/testing/ci/`                                    |
| `check-release-freeze.sh`                               | `ci.yml` (PRs into `test`)                              | Release freeze: refuses `dev` → `test` while the test → main PR has the label `release-frozen`; tests in `lib/testing/ci/`                           |
| `release-tag.sh`                                        | `release-tag.yml`                                       | Tags a push to `main` as `release-YYYY-MM-DD` and publishes its GitHub Release; tests in `lib/testing/ci/`                                           |

## Backend gates (check:gates)

_2026-12-07 (#3034)._ `check-gates.mjs` loads every `gates/*.gate.mjs` (sorted). A gate default-exports `{ id, title, why, collect(repoRoot) }`; `collect` returns the sorted list of violating repo-relative paths (use `trackedFiles()` from `gates/lib.mjs`, so `node_modules` and `.next` are never scanned). Its baseline is `gates/<id>.baseline.json` = `{ count, items }`. CI fails when the current count is above `count` and prints the items not in the baseline. There is no shared baseline file and no registry, so gate PRs never conflict.

- **Add a gate:** two new files, `gates/<id>.gate.mjs` and `gates/<id>.baseline.json` (create the latter with `npm run check:gates -- --gate <id> --update-baseline`).
- **Lower a baseline** after fixing violations: `npm run check:gates -- --update-baseline`. It refuses to raise anything; a raise is a hand edit of the JSON that a reviewer has to accept.
- Options: `--gate <id>` (one gate), `--json`. Tests: `lib/testing/ci/check-gates.unit.test.ts` (outside `scripts/` because jest's `testMatch` does not cover `scripts/ci`).

## Migration gates

_2026-12-07._ Gates `migration-rls` (and its sibling `migration-definer`) read new files in `supabase/migrations/`, not the whole history. `gates/sql-scan.mjs` is the shared tokenizer (comments, strings, dollar quotes, `DO` blocks), `gates/sql-clauses.mjs` the shared identifier and clause parsing; neither is a gate.

- **Cutoff:** only migrations with a version above `GATE_CUTOFF` (`gates/sql-scan.mjs`) are read, because merged migrations are immutable (`.claude/rules/migrations.md`). Do not edit an older file to satisfy a gate; if one ever has to be covered, add its items to the gate's baseline.
- **`migration-rls`:** a table created in `public` needs, in the same file, `enable row level security`, a policy and `revoke ... from anon`. Temp tables are not checked. **Partitions are checked as tables** (`partition of`, or a table later `attach partition`ed): a query straight at a partition uses the partition's own RLS, not the parent's policies, so it needs RLS enabled and the revoke; the policy is optional for it (RLS without a policy denies everything).
- **Opt-outs** are `--` comments: `-- rls-gate: skip-table <name> <reason>` for one table, `-- rls-gate: skip <reason>` for the file. The reason is required. Comments are read from the top level of the file only: a table created inside a `DO` block is checked, but its opt-out has to be written outside the block.
- Tests: `lib/testing/ci/migration-rls.gate.unit.test.ts` (fixtures from `lib/testing/ci/gate-fixture.ts`).

## UI gates

_2026-12-09._ `ui-raw-element`, `ui-list-table`, `ui-page-title` and `ui-inline-style` hold the component contract of `docs/DESIGN_SYSTEM.md` ("Component contract"): controls only from shadcn (`components/ui/`), lists only through `DataList`, page titles only through the shared headers, no static inline style. They read `.tsx` files in `app/` and `components/` (not `components/ui/`, tests, or files rendered by `next/og`); `gates/ui-scan.mjs` is their shared scanner, not a gate. Items are `<path>#<n>` per occurrence (`ui-list-table`: one per file). Tests: `lib/testing/ci/ui-gates.gate.unit.test.ts`.

The pre-commit hook is `.husky/pre-commit` → `npx lint-staged` (config in `package.json`: eslint, prettier and related Jest tests for staged `.ts/.tsx`; prettier for the rest).
