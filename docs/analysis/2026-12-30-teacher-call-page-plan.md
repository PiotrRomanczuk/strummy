# Teacher Call Page Implementation Plan

**Date**: 2026-12-30

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild `/for-teachers` into the page the owner sends after a phone call, with one action, "Umów 20 minut", and a short address `/pokaz`.

**Architecture:** The existing lead form and its database function stay the single way in; they gain one field (`preferred_time`) and a rule that a repeat request reopens the lead. The page is rebuilt around the form from server components reading next-intl messages. Three pull requests into `dev`, in order: data (Tasks 1–3), form (Task 4), page (Tasks 5–7).

**Tech Stack:** Next.js 16 App Router, React 19, Tailwind 4 with the project's tokens, next-intl, Zod, Supabase (Postgres function `submit_teacher_lead`, RLS), Jest, Playwright.

**Spec:** `docs/analysis/2026-12-30-teacher-call-page-design.md`. Read it first: the Polish copy lives there and is confirmed by the owner. Copy it verbatim.

## Global Constraints

- Work in a worktree cut from `origin/dev`. The main checkout holds another branch's uncommitted work: do not touch it.
- Branches: `feature/teacher-lead-preferred-time`, `feature/teacher-lead-form-booking`, `feature/teacher-call-page`. Each PR goes into `dev`, at most 500 changed lines, body names its OpenProject task.
- Before each commit: `npm run lint && npm run typecheck && npm test`; data tasks also `npm run test:rls`; Task 6 and 7 also `npm run check:structure`.
- No commit carries a co-author line.
- Size limits: `.tsx` at most 200 lines, other files 150, function bodies 50. Component files `Parent.Section.tsx`.
- Styling: classes with the tokens of `app/design-tokens.css` only. No `style={{…}}`, no hex colours. Touch targets at least 44 px, form inputs 16 px, labels above fields, visible focus.
- Polish copy comes verbatim from the spec. English is a faithful translation of it; `messages/pl.json` and `messages/en.json` keep the same keys.
- Nothing on the page claims: calendar sync, progress reports, AI, invoicing, "all features on", counts of releases or tests, a price or discount after the tests.
- Read `node_modules/next/dist/docs/` for any Next.js API you use (route handlers, `opengraph-image`, `searchParams`) before writing it.
- The repo is public: no student names in screenshots or tests, sample data only.
- Tests that write to the dev database delete exactly their own rows by token (`tests/helpers/purge.ts`), also on failure.
- Manual test report `docs/manual-tests/2026-12-30-teacher-call-page.html` before the last commit of each PR (one file, extended per PR).

## Review Focus

1. A teacher already in `teacher_leads` submits again after a call: the lead must come back as `new` with source `telefon`. Test in Task 1.
2. The onboarding request (`fileTeacherRequest`) hits an existing lead: status and source must not change. Test in Task 1.
3. Code that is live before the migration's new code deploys calls the function with the old nine named arguments: it must still work. Test in Task 1.
4. A phone set to English opens `/pokaz`: the first paint is Polish and the form submits with source `telefon`. Test in Task 7.
5. The form is submitted with only name and e-mail (no time, "more" never opened): it succeeds and no consent box blocks it. Test in Task 4.

---

### Task 1: Database: preferred time and reopening a lead

**Files:**

- Create: `supabase/migrations/<YYYYMMDDHHMMSS>_teacher_leads_preferred_time.sql` (timestamp later than every file in the folder)
- Modify: `lib/testing/rls/__tests__/teacher-leads.rls.test.ts`, `lib/testing/rls/__tests__/definer-grants-rpc.rls.test.ts` (only if it names the old signature)
- Regenerate: `database.types.ts`

**Interfaces:**

- Produces: column `teacher_leads.preferred_time text null`; function

  ```sql
  public.submit_teacher_lead(
    p_full_name text, p_email text, p_phone text default null,
    p_teaching_context text default null, p_student_count text default null,
    p_biggest_pain text default null, p_wants_contact boolean default true,
    p_source text default null, p_locale text default null,
    p_preferred_time text default null, p_reopen boolean default false
  ) returns uuid
  ```

- [ ] **Step 1: Write the failing RLS tests** in `teacher-leads.rls.test.ts`, each with its own token in the e-mail:
  - `stores preferred_time`: anon calls with `p_preferred_time: 'wtorek po 18'`; admin reads the row; value equals the input.
  - `a repeat request with p_reopen reopens the lead`: seed a lead with source `onboarding`, admin sets status `contacted`; anon calls again with `p_source: 'telefon', p_preferred_time: 'sobota rano', p_reopen: true`; row has `status = 'new'`, `source = 'telefon'`, `preferred_time = 'sobota rano'`.
  - `a repeat request without p_reopen keeps status and first source`: same seed, call with `p_source: 'onboarding'` only; `status = 'contacted'`, source unchanged, `preferred_time` unchanged.
  - `the old nine-argument call still works`: call with exactly the nine names used in `app/actions/teacher-leads.ts` today; returns an id.
  - `anon cannot read teacher_leads` and the five-per-hour limit: keep the existing tests green.
- [ ] **Step 2: Run** `npm run test:rls -- teacher-leads` — expected: the four new tests fail (unknown argument / column).
- [ ] **Step 3: Write the migration.** `alter table … add column if not exists preferred_time text`. Then `drop function if exists public.submit_teacher_lead(text, text, text, text, text, text, boolean, text, text)` and `create or replace` the eleven-argument version in the same file, so one function with that name exists. Body as today (`supabase/migrations/20260826150000_teacher_leads.sql`), with `preferred_time` trimmed and capped at 200 characters, and this conflict clause:

  ```sql
  source         = case when p_reopen then coalesce(excluded.source, public.teacher_leads.source)
                        else coalesce(public.teacher_leads.source, excluded.source) end,
  preferred_time = case when p_reopen then excluded.preferred_time
                        else public.teacher_leads.preferred_time end,
  status         = case when p_reopen then 'new' else public.teacher_leads.status end
  ```

  Keep `security definer`, `set search_path = public`, `revoke all … from public`, `grant execute … to anon, authenticated, service_role` for the new signature.

- [ ] **Step 4: Classify** `bash scripts/e2e-remote/migrate-db.sh classify <file>` — expected: not destructive (the dropped function is recreated). If it reports destructive, say so in the PR body; do not change the approach.
- [ ] **Step 5: Apply to the dev stack and regenerate types**: on `uwh`, `docker exec -i supabase_db_StrummyDevelopment psql -U postgres -d postgres < <file>`, then `npm run db:types`. Commit only the lines this migration explains.
- [ ] **Step 6: Run** `npm run test:rls -- teacher-leads definer-grants` — expected: PASS, leak check clean.
- [ ] **Step 7: Commit** `feat(leads): a lead keeps the time that suits the teacher and reopens on a new request`.

### Task 2: Schema, action and owner mail carry the preferred time

**Files:**

- Modify: `schemas/TeacherLeadSchema.ts`, `app/actions/teacher-leads.ts`, `lib/email/templates/teacher-lead-notification.ts`
- Test: `app/actions/teacher-leads.rls.test.ts`, the template's existing unit test (create `teacher-lead-notification.unit.test.ts` beside it if none)

**Interfaces:**

- Consumes: Task 1's function.
- Produces: `TeacherLeadFormSchema` field `preferredTime: optionalText(200, 'validation.timeTooLong')`; `TeacherLeadRow.preferred_time: string | null`; the action passes `p_preferred_time: parsed.data.preferredTime || null, p_reopen: true`; the template input gains `preferredTime: string | null`.

- [ ] **Step 1: Failing tests.** Action RLS test: submit with `preferredTime: 'wtorek po 18'`, the stored row has it; submit twice for one address, the second with `source: 'telefon'`, row ends `new` / `telefon`. Template test: the HTML contains the preferred time when given and no empty row when null; the subject line is unchanged.
- [ ] **Step 2: Run** them — expected: FAIL.
- [ ] **Step 3: Implement** the three changes above. `wantsContact` stays in the schema with default `true` (the column stays; the form stops showing it in Task 4).
- [ ] **Step 4: Run** `npm test -- teacher-lead` and `npm run test:rls -- teacher-leads` — expected: PASS.
- [ ] **Step 5: Commit** `feat(leads): the request and the owner's mail carry the preferred time`.

### Task 3: Admin lead list shows phone and preferred time

**Files:**

- Modify: `lib/services/teacher-leads-queries.ts`, `components/admin/teacher-leads/TeacherLeads.Row.tsx`, `TeacherLeads.Table.tsx`, `messages/pl.json`, `messages/en.json` (the list's namespace)
- Test: `components/admin/teacher-leads/TeacherLeads.test.tsx`

**Interfaces:**

- Produces: `TeacherLeadListItem` also picks `'phone' | 'preferred_time'`; `COLUMNS` includes both.

- [ ] **Step 1: Failing test**: a lead with `phone: '+48 600 100 200'` and `preferred_time: 'sobota rano'` renders both; the phone is a `tel:` link; a lead without them renders a dash, not an empty cell. On 390 px the row stacks and nothing scrolls sideways (assert the stacked markup the table already uses for phones, or add it).
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** Column labels: "Telefon", "Kiedy pasuje" / "Phone", "Preferred time". **Step 4: Run** `npm test -- TeacherLeads` — PASS.
- [ ] **Step 5: Manual test report section, commit** `feat(admin): the lead list shows phone and preferred time`, open PR 1 into `dev`.

### Task 4: The form books a showing

**Files:**

- Modify: `components/for-teachers/TeacherLeadForm.tsx`, `TeacherLeadForm.Fields.tsx`, `TeacherLeadForm.Optional.tsx`, `TeacherLeadForm.Success.tsx`, `teacher-lead-form.types.ts`, `teacher-lead-form.helpers.ts`, `teacher-lead-form.constants.ts`, `messages/pl.json`, `messages/en.json` (`ForTeachers.form`, `.success`, `.validation`)
- Create: `components/for-teachers/TeacherLeadForm.More.tsx`
- Test: `components/for-teachers/TeacherLeadForm.test.tsx`

**Interfaces:**

- Consumes: `preferredTime` from Task 2.
- Produces: `LeadFieldValues` gains `preferredTime: string` and loses `teachingContext`; test ids `lead-phone`, `lead-time`, `lead-more` (the disclosure button), existing `lead-name`, `lead-email`, `lead-submit` unchanged.

Field order: name (required), e-mail (required), phone (optional, visible), "Kiedy Ci pasuje?" (optional, visible, placeholder "np. wtorek po 18 albo sobota rano"), then a closed disclosure "Opowiedz więcej" holding student count and "Co zjada Ci teraz najwięcej czasu?". No consent checkbox. Under the button: "Użyję tych danych tylko po to, żeby się z Tobą umówić. Żadnej listy mailingowej." with the existing link to `/beta`. Heading "Umów 20 minut", lede and success text from the spec; button "Umów pokaz".

- [ ] **Step 1: Failing tests**: the time field is visible and reaches `submitTeacherLead` as `preferredTime`; `lead-more` is closed by default (`aria-expanded="false"`), opening it shows student count and the pain field; no element with test id `lead-consent`; no "Gdzie uczysz?" field; submitting only name and e-mail calls the action with `wantsContact: true` and reaches the success state; a 201-character time shows `validation.timeTooLong`.
- [ ] **Step 2: Run** `npm test -- TeacherLeadForm` — FAIL. **Step 3: Implement.** The disclosure is a native `button` with `aria-expanded` and `aria-controls`; no new library. **Step 4: Run** — PASS; update `tests/e2e/smoke/for-teachers.spec.ts` selectors it breaks and run that one spec on `--project="Desktop Chrome"` against the dev stack.
- [ ] **Step 5: Manual test report section, commit** `feat(for-teachers): the form asks when a showing suits the teacher`, open PR 2 into `dev`.

### Task 5: Screenshots for the page

**Files:**

- Create: `tests/e2e/manual/for-teachers.shots.spec.ts` (opt-in, same pattern and helpers as `tests/e2e/manual/product-walkthrough.shots.ts`)
- Create: `public/for-teachers/after-lesson.png`, `student-songs.png`, `homework.png`, `student-home.png`

**Interfaces:**

- Produces: the four files above, 390 px wide viewport at device scale 2, light theme, Polish UI, sample studio data.

- [ ] **Step 1: Write the shot list**: `after-lesson` = a lesson's page with songs and notes filled (teacher); `student-songs` = a student's repertoire with stages (teacher); `homework` = an assignment with a due date (teacher); `student-home` = the student's dashboard (student). Crop to the part of the screen that shows the point; no browser chrome.
- [ ] **Step 2: Run** `npx playwright test tests/e2e/manual/for-teachers.shots.spec.ts --project="Desktop Chrome"` against the dev stack. Check each image by eye: Polish labels, no real names, nothing from hidden features (AI, exercises, fretboard menu).
- [ ] **Step 3: Commit** `chore(for-teachers): phone screenshots of the three core screens` on the branch of Task 6. Write the command into the manual test report.

### Task 6: The page

**Files:**

- Modify: `app/for-teachers/page.tsx`, `components/shared/PublicHeader.tsx`, `components/for-teachers/index.ts`, `messages/pl.json`, `messages/en.json` (`ForTeachers.meta`, `.hero`, new `.does`, `.student`, `.beta`, `.demo`, `.contact`)
- Create: `components/for-teachers/ForTeachersPage.tsx`, `ForTeachersPage.Opening.tsx`, `ForTeachersPage.Does.tsx`, `ForTeachersPage.Beta.tsx`, `ForTeachersPage.test.tsx`, `app/for-teachers/opengraph-image.tsx`
- Test: `components/shared/PublicHeader.test.tsx` (create beside the file if none)

**Interfaces:**

- Consumes: Task 4's form, Task 5's images.
- Produces: `PublicHeaderProps.showSignIn?: boolean` (default `true`); `ForTeachersPage({ isSignedIn, showLanguage, isDemoOffered }: { isSignedIn: boolean; showLanguage: boolean; isDemoOffered: boolean })`; the form container has `id="umow"`; test ids `for-teachers-book` (main button, `href="#umow"`), `for-teachers-demo-link` (kept).

Section order and copy: spec, "The page" and "Draft copy". The photo is `public/landing/founder.jpg` through `next/image` with the caption from the spec. Each of the three "does" blocks is heading, one sentence, one image with a real `alt`. `isDemoOffered` comes from one constant `FOR_TEACHERS_DEMO_OFFERED = true` in `components/for-teachers/teacher-lead-form.constants.ts`; when false the demo link is absent from the page and from the success screen (`TeacherLeadForm.Success.tsx` reads the same constant).

- [ ] **Step 1: Failing tests.**
  - `PublicHeader`: with `showSignIn={false} showDemo={false}` and no session, neither `public-signin` nor `public-demo` renders; with a session the studio button still renders.
  - `ForTeachersPage` (Polish messages): exactly one `h1`; the main button points at `#umow`; the three headings "Po lekcji", "Utwory ucznia", "Zadanie domowe" each have an image with non-empty `alt`; the beta list contains "Za darmo w czasie testów."; the text contains none of: "Kalendarzem Google albo", "raport", "AI", "zniżk"; with `isDemoOffered={false}` there is no `for-teachers-demo-link`.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement.** `page.tsx` reads `searchParams.lang` the way `app/fretboard/page.tsx` does (`requestedLocale`, explicit `NextIntlClientProvider`, `showLanguage={!explicit}`); `generateMetadata` uses the same locale and adds `alternates.canonical`, `openGraph` and `twitter` like the fretboard page. First check whether the existing smoke test "`?lang=pl` renders Polish" already passes on a first visit with an English `Accept-Language` and no cookie; if it does, keep the simpler code and skip the provider. `opengraph-image.tsx`: 1200×630, the headline from the spec and the logo, built with the `tw` prop.
- [ ] **Step 4: Run** `npm test -- ForTeachersPage PublicHeader`, `npm run check:structure`, then open the page with `npm run dev` at 390 px and at desktop width, light and dark: no sideways scroll, focus visible on every control, the button scrolls to the form.
- [ ] **Step 5: Commit** `feat(for-teachers): the page a teacher opens after a call`.

### Task 7: Short address, one home-page sentence, end-to-end check

**Files:**

- Create: `app/pokaz/route.ts`
- Modify: `messages/pl.json`, `messages/en.json` (`Landing.gettingStarted.step2Title`, `.step2Body`), `lib/config/module-map.mjs` (add `app/pokaz` to the public-pages pattern at the `for-teachers` line), `tests/e2e/smoke/for-teachers.spec.ts`, `docs/app-blueprint/` public-pages document (the teacher page and `/pokaz`)
- Test: `app/pokaz/route.unit.test.ts`

**Interfaces:**

- Produces: `GET /pokaz` answers 307 with `Location: /for-teachers?source=telefon&lang=pl`. It is not added to `PUBLIC_ROUTES` (no sitemap entry).

Home page copy: `step2Title` "Umawiamy 20 minut pokazu" / "We book a 20-minute showing"; `step2Body` "Czytam każde zgłoszenie i odpisuję osobiście. Pokazuję Ci Strummy na swoim ekranie, a jeśli uznasz, że warto, zakładam Ci pracownię." / its English translation. Nothing else on the home page changes.

- [ ] **Step 1: Failing unit test**: the handler returns status 307 and that exact `Location` path and query.
- [ ] **Step 2: Implement the route**, run the test — PASS.
- [ ] **Step 3: Extend the smoke spec** (at most these additions; the file stays under ten tests):
  - `"/pokaz" lands on the Polish page`: context with `locale: 'en-US'`, go to `/pokaz`; URL ends `/for-teachers?source=telefon&lang=pl`; the `h1` contains "Pokażę Ci w 20 minut".
  - `a called teacher books a showing`: from `/pokaz`, fill name, a per-run e-mail and "wtorek po 18", submit, see the success heading; with the admin client the row has `source = 'telefon'` and `preferred_time = 'wtorek po 18'`; the row is purged in `afterAll`.
  - the same booking at a 390 px viewport, asserting `document.documentElement.scrollWidth <= 390`.
- [ ] **Step 4: Run** `npx playwright test tests/e2e/smoke/for-teachers.spec.ts tests/e2e/smoke/landing-page.spec.ts --project="Desktop Chrome"` against the dev stack — PASS, leak list empty.
- [ ] **Step 5: Finish the manual test report** (phone and desktop screenshots of the page in both themes, the `/pokaz` steps, the lead in the admin list), **commit** `feat(for-teachers): the short address /pokaz and the home page step that matches it`, open PR 3 into `dev` with the label `e2e`, then push once more so the label takes effect.

### Task 8: Tracker and vault (no code)

- [ ] Before Task 1: `opj` tasks under module "Public pages", function #1873, one per pull request, with the spec's path in the description; set the PR link and state as each opens.
- [ ] After PR 3 merges: update the descriptions of function #1873 and view #3002 (entries, files, tests, commit), add a view for `/pokaz`, add the `preferred_time` row to the lead data map #1458, comment on #2121 (consent box removed) and on #4015 (the teacher page now has one button).
- [ ] Vault: in `1-Projekty/Strummy/Strummy.md` record the decisions of 2026-12-30 (showing first, video call, free during tests, five teachers) and link the call script.

## Not in this plan

The five conditions under "What has to be true before the first call" in the spec: the release to `main`, the production demo, production mail, task #1923 and the list of teachers. Until the first of them, `strummy.online/pokaz` does not exist.
