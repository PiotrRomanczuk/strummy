---
description: Development workflow — task tracker, commit format, PR into dev, non-blocking CI, remote sessions, PR descriptions
---

## Development Workflow

1. **Pick the task from the owner's tracker** -- tasks live in OpenProject (outside this repo, not in GitHub Issues); the owner assigns the task number. Confidential and infra tasks never go into this public repo
2. **Branch from `dev`** -- `feature/short-description`, `fix/short-description`, `refactor/short-description`
3. **Commit format** -- `type(scope): description`
4. **Test before push** -- `npm run lint && npm run typecheck && npm test` (or `/verify`, which runs all three)
5. **Create PR** -- descriptive title, `OpenProject #<task>` in the body so the task can be found from the PR
6. **PR into `dev`** -- then `dev` → `test` (verification) → `main` (production).
   A PR into `dev` merges without the owner once CI is green and the
   independent `pr-review` agent gave "✅ Można scalać" for its head commit
   (owner decision 2026-11-22). **Only the owner merges into `main`**, after
   checking `test`; that merge deploys to **Vercel production** and is tagged
   `release-YYYY-MM-DD` by CI. While the `test` → `main` PR carries the label
   `release-frozen`, `dev` does not enter `test`; corrections go `fix/*` →
   `test` → `dev` (`branch-safety.md`, "A release").
7. **Verify on `strummy.online`** right after the merge into `main` -- crons run on
   production deployments and _will_ email students once
   `STUDENT_EMAILS_ENABLED=true` is set.

Only `main` and `test` are built on Vercel (since 2026-11-22: previews of
`dev` and of every PR used up the Hobby limit of 100 deployments a day).
Smoke a change with `npm run dev` against the dev stack before the PR, and on
the `test` preview before it reaches `main`.

## Non-Blocking CI (Ship, Don't Wait)

A PR's checks take 10–25 minutes — NEVER sit and watch them. Red interrupts
you; green waits for review. The loop:

1. **Push and open the PR into `dev`** — then leave it. It merges once CI is
   green and `pr-review` gave ✅ for the head commit; a session may merge its
   own PR into `dev` only then (`gh pr merge <n> --merge`; the Mac hook
   `guard-bash.py` refuses anything else). Never merge into `main` and never
   approve a PR. Promotions `dev` → `test` → `main` use a merge commit, never
   a squash — a squash makes the branches diverge.
2. **Start the next task NOW**, before the checks finish:
   - Independent task → new branch off `dev`, or a worktree under
     `.claude/worktrees/` to keep the current checkout untouched.
   - Dependent task → branch off the un-merged feature branch (stacking is
     fine). PRs into `dev` land as merge commits, so once the base PR is
     merged, `git rebase origin/dev` (or merging `origin/dev`) is enough. Only
     if the base was squashed:
     `git rebase --onto origin/dev <old-base-branch> <your-branch>`, because
     a squash rewrites history and a plain rebase replays duplicates.
3. **Check statuses in batches, not per-push**: `gh pr status` /
   `gh pr checks <pr>`. Remote sessions:
   `subscribe_pr_activity` on the PR — failures arrive as events; no polling.
4. **On a red check or a 🟠/🔴 review**: fix on that branch, push, move on
   again. A push makes `pr-review` read the new head commit (hourly). The only
   time CI blocks you is an actual failure — which arrives as an interrupt,
   not a wait.

## Remote Sessions (Claude Code on the web)

The Obsidian vault (`~/Obsidian/...`) is unreachable from cloud containers —
skip vault steps, note the skip in the PR body, and leave a follow-up so the
vault gets updated from the Mac. Never fail or stall a task over an
unreachable local-only path.

The `uwh` dev stack is LAN-only; a remote session uses its own database
instead. `npm run setup:cloud` starts a throwaway Supabase stack in the
session (every migration of the branch, seed, the four role logins) and writes
`.env.local`. Then `npm run dev` and `npm run test:rls` work normally; run
`test:flows` against a build (`docs/remote-dev-db-access.md`). Run
`npm run setup:cloud -- fresh` after switching a branch or adding a migration;
plain `npm run setup:cloud` brings the stack back in a resumed session. AI
answers come from the mock provider and mail lands in Mailpit; other external
APIs are not configured, so say in the PR body when a change to one was not
exercised.
Applying migrations to `StrummyDevelopment` itself stays with `deploy-db.yml`.

## PR Descriptions

The GitHub Release of each merge into `main` is only a list of PR titles -- the
PR title and body are what a reader has. Write
3–5 lines: what works now, what did not work before, any manual step (env var,
migration). Screenshots for UI changes.
