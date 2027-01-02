# Teacher call page: design

**Date**: 2026-12-30
**Author**: Claude session with the owner
**Scope**: the public page `/for-teachers`, its form, and the call script that goes with it
**Status**: design for approval; nothing is built

## Intent

The owner will phone other guitar teachers and propose that they try Strummy.
After a call he sends one link. The teacher opens it on a phone, sees in two
minutes what the call was about, and books a 20-minute live showing.

Accounts for outside teachers come later. The first step is a showing on the
owner's screen (owner decision 2026-12-22, confirmed 2026-12-30).

## Goals

- One page that matches what was said on the phone, readable in two minutes on a 390 px screen.
- One main action: **"Umów 20 minut"**. One secondary action: open the sample studio.
- Every claim on the page is true on the commit that is live.
- The owner can tell which requests came from calls.

## Non-goals

- The home page `/` stays as it is. Its known problems (tasks #154, #1924, #4015) are separate work.
- No teacher sign-up, no account creation, no first-steps screen for a new teacher.
- No pricing page, no search-engine work, no English copy review beyond keeping both languages complete.
- No third-party booking tool.

## Anti-goals

- A promise the product does not keep: calendar sync, progress reports, AI, invoicing, "all features on", release and test counts.
- A second way in that competes with the main button.
- A teacher leaving the page believing they will get an account now.

## What exists today

- `/for-teachers` (`app/for-teachers/page.tsx`): headline, link to the demo, and `TeacherLeadForm` (`components/for-teachers/`). Name and e-mail are required; phone, where they teach, number of students and "what eats your time" are optional.
- The form calls `submit_teacher_lead` (`supabase/migrations/20260826150000_teacher_leads.sql`), which upserts by e-mail into `teacher_leads`, limits one address to five submissions an hour and mails the owner (`app/actions/teacher-leads.ts`). `?source=` is stored.
- Seven places link to `/for-teachers`: the home page (hero, getting started, final call, footer), the demo banner, the sign-in form and the public fretboard. `/sign-up` redirects there, and the registration-refused message points there too. So the page is also read by people who were not called; it must make sense to them.
- The demo is `/sign-in?demo=true`: it signs the visitor into a sample teacher account. Writes are blocked there.
- Language: default English, chosen from `Accept-Language`. `/fretboard` honours `?lang=pl` on the first paint; `/for-teachers` does not.
- No open pull request touches these files (checked 2026-12-30, four open).
- Production (`main`) is at 2026-11-25. Everything on `dev` since then, the December landing included, is not on `strummy.online`.

## Approaches

**Where the page lives**

1. **Rebuild `/for-teachers`** (chosen). Every existing link already points there, the form and the lead list exist, and the address is short enough to say on the phone.
2. A new address such as `/pokaz`. Two teacher pages would then say different things, and seven links would point at the weaker one.
3. Rebuild the home page. It serves other visitors (students, people from search) and is a much larger job; it does not help the first five calls.

**How "Umów 20 minut" works**

1. **The existing form, plus one field "Kiedy Ci pasuje?"** (chosen). The owner confirms the time by SMS or phone. No third party, no new privacy text, all requests in one list with their source. With five teachers, confirming by hand is part of the relationship.
2. An external calendar (Calendly, Cal.com). The teacher gets a confirmed slot at once, but requests live in two places, a third party receives personal data and the privacy note must change.
3. Only a phone and WhatsApp link. No code, but nothing is recorded and the source of the request is lost.

## The page

Order on a phone, top to bottom. On desktop the form sits in a right-hand column, as today. It does not follow the scroll; the main button scrolls to it.

1. **Header**: the existing `PublicHeader`, showing only the logo and the language switch on this page. Its sign-in and demo buttons are hidden here, so nothing sits above the main action.
2. **Opening**: the owner's photo (`public/landing/founder.jpg`), his name, one sentence in the first person, and the main button, which scrolls to the form.
3. **Three things it does**, each a short heading, one sentence and one real phone screenshot:
   - after a lesson: what you played and what to practise, saved in a minute;
   - each student's songs and how far along each one is;
   - homework with a date, and you see when it is done.
4. **What your student sees**: one screenshot of the student's home screen and one sentence.
5. **Plainly, what this is**: a short list. Beta. Looking for five teachers. Free. What the owner asks in return. What it does not do yet.
6. **Form**: heading "Umów 20 minut", fields below.
7. **Secondary link**: "Zobacz przykładową pracownię" to `/sign-in?demo=true`, with the note that nothing there touches real data. The same link stays on the success screen. If the production demo is not good (see below), both are left out.
8. **Footer line**: the owner's phone or WhatsApp, and links to `/beta` and `/privacy`.

### Draft copy (Polish; the owner edits freely)

- Eyebrow: "Dla nauczycieli gitary"
- Headline: "Uczę gitary i zrobiłem to dla siebie. Pokażę Ci w 20 minut, online."
- Caption by the photo: "Piotr Romańczuk. Uczę gitary w Warszawie od 13 lat, przez ten czas miałem ponad 200 uczniów." (numbers given by the owner on 2026-12-30)
- Lede: "Strummy pamięta, co każdy uczeń grał i co ma ćwiczyć. Wchodzisz na lekcję i wiesz, gdzie skończyliście."
- Button: "Umów 20 minut"
- Section 3 headings: "Po lekcji", "Utwory ucznia", "Zadanie domowe"
- Section 4 heading: "Co widzi uczeń"
- Section 5 heading: "Uczciwie: to jest beta"
- Section 5 lines: "Używam tego na co dzień z dziesiątką swoich uczniów. Teraz szukam pięciu nauczycieli, którzy sprawdzą to na swoich." (about ten students in Strummy now, owner 2026-12-30) / "Najpierw pokażę Ci wszystko na swoim ekranie, w rozmowie wideo. Jeśli uznasz, że warto, założę Ci konto." / "Za darmo w czasie testów." / "W zamian proszę o 15 minut rozmowy po dwóch tygodniach: co działa, co przeszkadza." / "Czego jeszcze nie ma: faktur, aplikacji w sklepie, a synchronizacja z Kalendarzem Google jest na razie wyłączona dla nowych kont."
- Form heading: "Umów 20 minut"; lede: "Zostaw kontakt i napisz, kiedy Ci pasuje. Potwierdzę termin i wyślę link do rozmowy wideo."
- Success: "Dziękuję. Odezwę się, żeby potwierdzić termin."

### Form

- Required: name, e-mail. Visible and optional: phone, **"Kiedy Ci pasuje?"** (free text, up to 200 characters, placeholder "np. wtorek po 18 albo sobota rano").
- Behind "Opowiedz więcej" (closed by default): number of students, what eats your time. "Where do you teach" is removed from this page; the column stays.
- The pre-ticked contact consent goes away (task #2121). Asking for a showing is itself the request to be contacted; one sentence under the button says what the contact details are used for.
- Phone stays optional: the owner already has the number of anyone he called, and a visitor from elsewhere can be answered by e-mail.
- `source` keeps coming from `?source=` / `?utm_source=`.
- **Short address for calls:** `strummy.online/pokaz` redirects to `/for-teachers?source=telefon&lang=pl`. It is easy to say on the phone and to type into an SMS, and it forces Polish even on a phone set to English.

### Data

- One additive migration: `teacher_leads.preferred_time text` (nullable), and `submit_teacher_lead` takes it as a new last parameter with a default. The builder must make sure exactly one function with that name remains callable, so the API does not see two candidates.
- **A teacher who is already on file** (same e-mail) and submits this form again: the new source and the new preferred time replace the old ones, and the lead goes back to "new", so it shows up as unhandled. Today the first source is kept and the status is not touched, which would hide exactly the requests that come from calls. The other caller of the function (the onboarding request, `app/actions/onboarding.helpers.ts`) keeps today's behaviour.
- `TeacherLeadFormSchema`, the action and the owner's notification mail carry the new field. The admin lead list shows the preferred time and the phone number, so the owner can confirm a time from the list when the mail did not arrive.
- Table ownership is unchanged: `teacher_leads` belongs to the module "Public pages".

### Language

- The page honours `?lang=` on the first paint, the way `/fretboard` does, including how the language switch behaves there. Polish and English messages stay complete; Polish is written first and English follows it.
- Metadata gets a Polish title and description and a share image, so the link looks right in SMS and WhatsApp previews.

### Screenshots

- Taken from the dev stack's sample studio at 390 px, on the commit being released, after the 2026-12-29 simplification. Sample data only.
- Stored under `public/for-teachers/`. The files in `public/screenshots/` are from July and are not reused.
- How they are produced (the review gallery or a small Playwright script) is the builder's call; the command is written into the manual test report so they can be retaken.

### Look

- The project's own design (`docs/DESIGN_SYSTEM.md`: ivory, ink, gold; Fraunces and Geist; light and dark). Classes from `app/design-tokens.css` only, no inline styles.
- No animation beyond what `PublicHeader` already has. Stock photos are allowed on this page (owner decision 2026-12-30, replacing the 2026-12-21 rule for this page); no generated pictures. The three photos are in `public/for-teachers/` with their source noted in its README.
- Touch targets at least 44 px, form fields at 16 px, visible focus, labels above fields.

### One sentence on the home page

The home page says that leaving contact details gets you a teacher account
(`Landing.gettingStarted`, step 2). That contradicts this page. The wording of
that one step changes to match (first a showing, then an account); nothing
else on the home page is touched.

## Mockup accepted on 2026-12-30

The owner accepted a mockup built on the existing "Strummy v2: Dla nauczycieli" design (2026-12-06). It changes the page above in these points; where they differ, this section wins.

- **Opening**: on desktop the form card sits to the right of the headline (v2 option 1a). In the headline "dla siebie" is set in italic gold. The owner's photo is a 64 px round picture beside the caption.
- **Three things**: three cards numbered 01, 02, 03 under the eyebrow "Co robi" and the heading "Trzy rzeczy, które robisz po każdej lekcji" ("po każdej lekcji" in italic gold). Each card: number, heading, one sentence, phone screenshot.
  - "Po lekcji": "Zapisujesz, co graliście i co uczeń ma ćwiczyć. Zajmuje to minutę."
  - "Utwory ucznia": "Każdy uczeń ma swoją listę utworów. Widzisz, na jakim etapie jest każdy z nich."
  - "Zadanie domowe": "Zadajesz z terminem i widzisz, kiedy jest zrobione."
- **What the student sees**: eyebrow "Druga strona", heading "Co widzi uczeń", sentence "Uczeń otwiera aplikację i widzi, co ma ćwiczyć przed następną lekcją.", three points: "Zadanie na ten tydzień, z terminem." / "Swoje utwory i etap każdego z nich." / "Termin następnej lekcji." Picture: the lesson photo with the student's phone screenshot laid over its lower right corner (on a phone: screenshot under the photo, overlapping it).
- **Beta**: eyebrow "Beta", heading "Uczciwie: to jest beta" ("beta" in italic gold), the photo of hands on a fretboard, and five cards, each a small label over one of the five confirmed sentences, in this order: "Kto już używa", "Jak zaczynamy", "Ile kosztuje", "O co proszę", "Ograniczenia". The last card spans the full width.
- **Closing band**: the dark photo full width under a dark overlay, heading "Pokażę Ci to w 20 minut", line "Na swoim ekranie, w rozmowie wideo.", a gold button "Umów 20 minut" that scrolls to the form, then the demo link and its note. On a phone the band has only the heading and the line and sits directly above the form; the demo link follows the form.
- **Footer line**: "Wolisz zadzwonić?" with the owner's number is shown only when a number is configured; the owner has not given one yet.

## The call script

A one-page note in the owner's vault, not in this public repository. It holds:
the opening sentence, the three things the page shows in the same words, the
ask (20 minutes, on his screen), what to say about price and accounts, the SMS
with the link, and a line per call for the outcome. It is written together
with the final copy so the two agree.

## Tests

- Component tests beside the form: the new field, the closed "more" section, no consent box, the success state.
- RLS test for `submit_teacher_lead` with `preferred_time`: anonymous can submit, cannot read; the rate limit still holds; the row is deleted by the test.
- One Playwright check on Desktop Chrome and one at 390 px: open with `?source=telefon&lang=pl`, see Polish on first paint, submit, see the success state; the spec deletes its lead.
- Manual test report with phone and desktop screenshots in both themes.

## What has to be true before the first call

These are outside this change, and the page is of little use without them.

1. **A release to `main`.** Until then `strummy.online/for-teachers` shows the November page. Only the owner merges into `main`.
2. **The demo on production works and its sample data is fresh.** It was reported stale in December. If it cannot be made good in time, the secondary link is left out.
3. **Mail to the owner works on production**, or requests are seen only in the lead list.
4. **Task #1923**: analytics starts without consent. Sending strangers to the page makes this more pressing.
5. **A list of teachers to call.** None exists; the 1136 leads on file are music schools.

## Calls made in this document (for the owner to check)

- The page replaces `/for-teachers` instead of getting a new address.
- Booking is a form field, confirmed by hand; no calendar tool.
- Confirmed by the owner on 2026-12-30: the showing is a video call (no question about the city in the form); "za darmo w czasie testów", 15 minutes of conversation after two weeks, and no promise about what comes after the tests (no price, no discount).
- Also confirmed by the owner on 2026-12-30: "five teachers", the list of what is missing, the photo caption (13 years, over 200 students) and "about ten students in Strummy now".
- The page does not say that the student gets the lesson summary by e-mail, because whether student mail is on in production was not checked; it says the student sees it in the app.
- The existing promise of a permanent discount for beta users (home page) is not repeated here.
- "Where do you teach" leaves the form; consent box removed.
- The short address `/pokaz`; phone optional; a repeat request reopens the lead and replaces its source.
- The header on this page loses its sign-in and demo buttons.
- One step of the home page's "getting started" is reworded; the rest of the home page waits.
- Screenshots replace any illustration.

## Left to the builder

- Component split and file names within the project's rules; how the sticky form behaves on desktop.
- The exact migration shape for the changed function.
- How screenshots are generated.
- Updating the feature descriptions (#1873), the view (#3002) and the lead data map (#1458) in the owner's tracker.
