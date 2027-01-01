# Module review blueprint

_2026-12-23. Written after the first pass through the users module. Working version: the last two stages (views, closing) are described from the plan and get corrected when the first module is closed._

A repeatable way to answer three questions about one Strummy module (lessons, songs, assignments, payments…): what works and how, what is tested, what is left. It ends with a table in which every row is ✅ on `dev`.

## Definition of done

Paste as the session goal, with the module name filled in:

> Every row of the role table of module X is ✅ on `dev` for Admin, Teacher and Student: it works in code, has unit tests with edge cases, an RLS test with two teachers wherever access to data is involved, and E2E for the critical flows and permissions (at most 10 per feature). The PRs are merged into `dev` with green CI and a ✅ from `pr-review`, the tracker tasks are updated. Nothing goes to `main`. A row that waits for an owner decision counts only after the decision and its implementation.

## Stages

| #   | Stage          | Result                                              | Who                                     |
| --- | -------------- | --------------------------------------------------- | --------------------------------------- |
| 0   | Scope          | routes, actions, tables and screens of the module   | lead session                            |
| 1   | Role table     | operation × role: allowed / refused / own rows only | lead session + **owner decisions**      |
| 2   | State map      | per operation: entry points, tests, gaps            | read-only agent                         |
| 3   | State document | six sections (below)                                | lead session                            |
| 4   | Decisions      | A/B/C questions, one at a time, answer in the task  | owner                                   |
| 5   | Tasks          | one task per gap, tied to table rows                | lead session                            |
| 6   | Implementation | small PRs into `dev`, each with its tests           | agents                                  |
| 7   | Review         | verdict ✅/🟠/🔴 before the `hold` label comes off  | independent read-only agent + pr-review |
| 8   | Views          | designed → implemented → compared with the design   | agent with a browser                    |
| 9   | Closing        | whole table ✅, document and tasks up to date       | lead session                            |

Stages 4–7 loop until the table is green.

### 0. Scope

List what belongs to the module: `app/api/<module>/**`, Server Actions, pages under `app/dashboard/<module>/**`, components, tables and database functions, cron jobs, integrations. Write down what is deliberately left out.

### Module boundaries

Modules touch each other: a lesson holds songs, a lesson has a price, a rule about who teaches whom is enforced where lessons are written. One module is reviewed at a time, so the boundary has to be written down:

- A module **owns** its tables, its operations and its rules. The role table lists only the operations it owns.
- A place where another module's code has to obey this module's rule is a **contact point**: it is listed in the state document (rule, file, owning module of that file) and is fixed in the current review only when the rule would otherwise not hold. Example: the users module owns "who teaches whom", so the lesson write and the calendar import that could break it were fixed with it.
- Everything else found in a neighbouring module (prices, song data, payments) becomes a task for that module's own review. It is not decided and not changed now.
- Questions about a neighbouring module are not put to the owner during this review.

### 1. Role table

Rows are operations in the user's words ("Invite", "End a collaboration"), not route names. Columns are roles. A cell says: yes / no / own rows only. The table is the **specification**: where the code does something else, either the code is wrong or the table needs a decision. The owner approves it.

### 2. State map

A read-only agent goes row by row and reports for each:

- entry points in code (route, action, RPC, policy, trigger) with file paths;
- the tests that exist: unit, RLS, E2E, separately for the allowed path and for refusals;
- gaps and doubts, marked "from reading the code, not confirmed by a test".

### 3. State document

1. **State at a glance**: table `# | Operation | Works in code | Unit | RLS | E2E | What blocks ✅`, marked ✅ 🟠 ❌.
2. **How it works, row by row**: 2–4 sentences, entry points, doubts.
3. **What was done**: merged PRs, open PRs with their state.
4. **What is left**: owner decisions, tasks tied to rows, the most important missing tests.
5. **Views**: `View | tracker entry | designed | implementation PR | compared with design | notes`.
6. **What was not checked**: an honest list (browser, test and production databases, things only read).

The top always carries the date and time of the state and where the data comes from (code reading or tests that ran). The document describes open gaps, so it stays **outside this repository** (the repo is public): it lives with the owner's notes and the tracker.

### 4. Decisions

- One question at a time, with options A/B/C and a recommendation.
- Every answer goes straight into a comment on the task, with the date.
- Behaviour that a test pins but nobody approved is also a decision to confirm.
- A legal remark (GDPR, accounting) is marked as not verified by a lawyer.

### 5. Tasks

One task per gap: goal, steps, completion criteria, tests, the table rows it serves. Security gaps go only to the tracker, never into a PR, commit or issue.

### 6. Implementation

- One flow per PR, at most 500 lines, target `dev`. Dependent changes are stacked, with a note in the body.
- Every PR carries its tests: unit with edge cases; RLS with two teachers, a student and an anonymous caller; E2E only for critical flows and permissions (`.claude/rules/playwright-testing.md`).
- Mechanical work and tests go to a smaller model; RLS policies, migrations and permissions to the strongest one.
- One writing agent in the main checkout at a time. Read-only agents work in an isolated worktree.
- A migration applied to the shared dev stack before its merge needs an open PR, otherwise `db-parity` is red for everyone (`.claude/rules/migrations.md`).

### 7. Review

- A PR that touches permissions gets the label `hold` and an independent review with the instruction "try to break it" before `pr-review` decides.
- The reviewer also checks **every other entry point to the same rule**: imports, webhooks, cron jobs, any code that uses the admin client. A rule that holds in RLS can still be bypassed by server code that never checks it.
- A fix means another review. `hold` comes off only after ✅.

### 8. Views: three separate states

1. **Designed**: a design exists (file, link).
2. **Implemented**: the PR for the screen is merged.
3. **Matches the design**: a screenshot of the design beside a screenshot of the app (desktop and phone, Polish, every role), verdict: matches / small differences / diverges.

Only state 3 allows "implemented as designed" in the tracker. Screens that come out of a decision made during the review are recorded as "no design".

### 9. Closing

Every row ✅ in every column, PRs merged, tasks set to "on dev" with commit and tests, the state document carrying the current date, the "what was not checked" list handed to the owner.

## What the users module taught

- **Role table before code.** Most findings came from comparing "what should be" with "what the code does", not from reading code blind.
- **The database is the boundary, but not the only way in.** Server code with the admin client bypasses RLS; every rule needs a list of such entry points.
- **Refusal tests matter more than success tests.** Assert that the row did not change and that nothing appeared beside it.
- **An action must check the permission before it writes.** RLS refusing an update is not an error, so an action without its own check can report success for a write that never happened.
- **"Implemented" is not "matches the design".** Hence the three view states.
- **An agent's report is not proof.** In the state document separate: ran, read, assumed.
- **E2E has a limit.** A new test replaces an overlapping one; it does not add to the pile.

## Order of modules

First the modules where roles share data: lessons, assignments, songs and progress, payments. Then integrations (calendar, bookings, notifications). Last the modules without personal data. The owner decides the order.
