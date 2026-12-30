---
created: 2026-10-13
updated: 2026-12-30
domain: Billing & Payments
tables:
  [lesson_packages, package_purchases, lesson_credit_entries, billing_settings, billing_customers]
maturity: unbuilt
---

# Billing & Payments (lesson packages + inFakt)

## Purpose

Let the teacher **get paid for the lessons Strummy already counts** — without a spreadsheet. A
student buys a **prepaid package** (karnet, e.g. 4 or 8 lessons), every lesson the teacher
confirms as held takes one off the balance, and both sides see how many lessons are left or how
many are still to pay.

Money and invoices live in **inFakt**, the owner's accounting service: Strummy asks inFakt to
issue the invoice for a package, the student pays from inFakt's payment link, and Strummy adds
the lessons once inFakt reports the invoice as paid. Strummy holds no card data and runs no
payment gateway.

**Maturity: billing works by hand and families can see it; with inFakt configured a sale issues its invoice and a payment in inFakt credits the lessons (tested on the inFakt sandbox; production has no key yet).** A held lesson
takes one off the balance (database trigger); the teacher keeps a price list and the billing
start date under Settings → Płatności, and on the student page (tab "Rozliczenia") sells a
package, records a payment or withdraws an unpaid one, and sees the balance and its history
(`mounted`). Students and parents see the balance, what is due and the price list on
`/dashboard/billing` and on a home card (`mounted`). With `INFAKT_*` set, the tab also takes the
payer's invoice details, every sale issues a document in inFakt, a payment recorded in inFakt
marks the package paid (webhook + daily sync) and "Wpłata" marks the document paid in inFakt
(`mounted`, sandbox only: production has no key). The payment link needs Autopay on the account
(`unbuilt` until then), so the product walkthrough still lists online payment under "czego NIE
ma".

**Decisions this doc is built on** (owner, 2026-11-12):

| Question              | Decision                                                                                                                                                                                                      |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Who runs billing      | Only the admin (2026-12-29). Another teacher sees no price list, sales, rates or "count it", and cannot take back a "count it" the admin set on the lesson page; a student and a parent see their own balance |
| Billing model         | Prepaid packages from a shared price list; a student's `lesson_rate` overrides the price                                                                                                                      |
| Expiry                | Optional, in days from the payment, set in the price list; the teacher can move it (2026-12-06)                                                                                                               |
| First lesson          | Paid on its own, once per student, at its own price; a package counts from the second lesson (2026-12-06)                                                                                                     |
| Empty balance         | The balance may go negative; negative lessons are shown as "do zapłaty"                                                                                                                                       |
| Absence, cancellation | Free, unless the admin answers "did not take place, count it" (2026-12-06, 2026-12-29). `CANCELLED` + `absence_billable`                                                                                      |
| Which lessons count   | Lessons come from Google Calendar; a lesson counts only after the teacher confirms it was held (doc 02)                                                                                                       |
| Invoice               | Issued automatically in inFakt for every package                                                                                                                                                              |
| Payment               | inFakt payment link ("Szybka Płatność"); cash or a plain transfer is recorded by the teacher                                                                                                                  |
| Stripe                | Deferred until one of: foreign cards, automatic monthly tuition, Strummy charging other teachers (BIL-6, 8)                                                                                                   |

## Data model

All money columns are **integer grosze** (`*_cents`), currency fixed to `PLN`.

| Table                   | Key columns                                                                                                                                                                                                                                                                                                                                                                           | Notes                                                                                                                                                     |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `lesson_packages`       | `teacher_id, name, lesson_count (1–100), price_cents, valid_days null, is_active`                                                                                                                                                                                                                                                                                                     | The teacher's price list                                                                                                                                  |
| `package_purchases`     | `teacher_id, student_id, payer_id, kind (package · first_lesson), package_id null, description, lesson_count, amount_cents, status (pending · paid · cancelled · refunded), payment_method (infakt · transfer · cash · other), due_on, paid_at, refunded_at, refunded_cents, valid_days null, expires_on null, invoice_status, infakt_invoice_id unique, invoice_number, payment_url` | One sold package. Name, count and amount are copied at sale time                                                                                          |
| `lesson_credit_entries` | `teacher_id, student_id, delta (≠ 0), reason (purchase · lesson · manual · refund · expiry), purchase_id, lesson_id, note`                                                                                                                                                                                                                                                            | The ledger. Unique per `purchase_id` where `reason = purchase`, per `lesson_id` where `= lesson`, per `purchase_id` where `= refund` and where `= expiry` |
| `billing_settings`      | `teacher_id pk, billing_start_on, payment_term_days (default 7), first_lesson_price_cents null, transfer_instructions null`                                                                                                                                                                                                                                                           | One row per teacher                                                                                                                                       |
| `billing_customers`     | `profile_id pk, infakt_client_id unique`                                                                                                                                                                                                                                                                                                                                              | The payer's client record in inFakt                                                                                                                       |

**Derived, not stored**: a student's balance = `sum(lesson_credit_entries.delta)`. Storing it
would let it drift from its own history. The balance belongs to the
student–teacher pair: a package bought from one teacher never pays for another's lessons. A family
with several teachers sees one section per teacher; the home card shows the lowest balance.
_(owner's decision, built 2026-12-25)_

**`invoice_status`**: `pending` (not sent to inFakt yet) · `issuing` (a sync run holds the sale
while it calls inFakt; with `invoice_error = orphan_document: …` inFakt issued a document Strummy
could not store, checked by hand) · `issued` · `failed` (inFakt refused; retried) · `skipped`
(no inFakt key — dev and CI).

**Buyer data stays in inFakt.** Name, address and NIP are entered once and stored on the inFakt
client; Strummy keeps `infakt_client_id` only. It is a table, not a `profiles` column, because
users update their own profile row — whoever can change that id decides whose name the next
invoice carries.

**RLS** (ADR-0001 — the DB is the boundary): the teacher reads rows where `teacher_id =
current_profile_id()`; the student reads rows where `student_id` (or `payer_id`) is theirs; a
parent reads the child's rows through `is_child_of_parent()`; an admin reads all. A student also
reads the active price list of a teacher they have lessons with. **There is no `insert`,
`update` or `delete` policy for `authenticated` on any of the five tables** — every write goes
through a server action or the inFakt sync with the service-role client, so nobody signed in can
credit themselves.

## Behavior & rules

1. **A held lesson costs one.** When a lesson becomes `COMPLETED` and its `scheduled_at` is on
   or after the teacher's `billing_start_on`, the ledger gets one `lesson` entry of −1. When it
   leaves `COMPLETED` or is soft-deleted, the entry is removed. With no `billing_start_on` set,
   nothing is charged; the first sale sets it to the day of the sale (2026-12-25): older `COMPLETED` rows came from the historical calendar import and say
   nothing about what was paid.
   A lesson that did not take place costs nothing, unless the admin counts the absence
   (`lessons.absence_billable`): then it takes the same −1. The mark goes when the lesson is no
   longer cancelled. Only an admin sets it or takes it back; the trigger
   `trg_lessons_guard_absence_billable` refuses anybody else, a change of status included. The teacher can still delete or move such a lesson, as any other of theirs, and the charge follows the lesson. A lesson that was simply cancelled can still be charged by a manual correction.
2. **A paid package adds N — once.** Marking a purchase `paid` writes one `purchase` entry of
   `+lesson_count`. The unique index makes a second credit for the same purchase impossible,
   whether the sync runs twice or the teacher clicks twice.
3. **Price** = `lesson_rate × lesson_count` when the student has a `lesson_rate`, otherwise the
   package's `price_cents`. The result is copied into the purchase.
   **First lesson** = `first_lesson_price_cents`, whatever the student's rate. It is a sale of one
   lesson (`kind = first_lesson`, at most one that is not withdrawn per student and teacher): +1
   when paid and −1 when held cancel out, so the package bought next stays whole.
   When the first lesson was held before `billing_start_on`, selling it also takes that −1
   (`first-lesson-held.ts`): a `lesson` entry that names the sale, kept by the rebuild and removed
   when the sale is withdrawn.
   **After a Cal.com booking** of a new adult student Strummy issues it by itself (2026-12-25,
   `first-lesson-offer.ts`), when the teacher has set the price and the student has no other lesson
   with them and bought nothing yet. Such a sale has `created_by` null. Calling the booking off
   withdraws it while it is unpaid; a sale the teacher issued by hand stays. For a child the
   teacher issues it by hand (owner decision 2026-12-06: adults first).
   It is due on the day of the lesson at the latest. The `payment_requested` mail carries the
   lesson's date and Warsaw time; a student without an account gets no "open Strummy" button.
   Paying it invites the student to Strummy, once, however the payment was recorded
   (`first-lesson-invite.ts`); a child or a student without an address is not invited.
4. **The invoice is issued when the package is created**, with a due date of
   `payment_term_days`, and inFakt emails it to the payer. Strummy stores the invoice number and
   the payment link.
5. **inFakt is the only automatic path to `paid`.** `syncPurchasePayments()` asks inFakt for the
   status of every `pending` purchase — on the billing pages (rate-limited) and in the daily
   dispatcher. The teacher's manual "Wpłata" marks the purchase paid _and_ the invoice paid in
   inFakt, so the two never disagree.
6. **An inFakt failure never blocks a sale.** The purchase is saved with `invoice_status =
failed` and retried; without an API key it is `skipped`, so dev and CI never issue a real
   invoice.
7. **VAT rate or exemption basis comes from configuration**, not code (BIL-7).
8. **Demo and dev accounts** are blocked by `guardTestAccountMutation` as everywhere else.
9. **Paying by transfer needs no link.** `transfer_instructions` is the teacher's own text (up to
   500 characters). A family reads it only through `transfer_instructions_for()`, and only while a
   package from that teacher is unpaid; the settings row itself stays the teacher's.
10. **Mistakes have three ways back** (2026-12-25).

- "Cofnij wpłatę" (`undo_package_payment`): the sale awaits payment again and its credit is gone.
  Refused once the sale has an inFakt document, which already knows about the payment.
- "Zwrot" (`refund_package_purchase`): the sale becomes `refunded` and the lessons left leave the
  balance as one `refund` entry. Lessons left = what remains of that package (`package_lessons_left`);
  money given back = their share of the price (`refunded_cents`). Strummy records the refund only:
  the transfer and the correction of the invoice are made outside it. A refunded sale stays
  refunded when inFakt keeps reporting the invoice as paid; income counts what was kept.
- "Popraw saldo": a `manual` entry of ±1–100 lessons with a required reason, visible in the
  family's balance history.

11. **A package can expire** (2026-12-25, `20261225160000`). `lesson_packages.valid_days` is copied
    into the sale; the payment sets `expires_on`, the last day the package can be used (Warsaw).
    The day after, the daily job (`billing-package-expiry`) takes what is left of it off the balance
    as one `expiry` entry.

- What is left comes from replaying the account's history (`apply_package_expiry`): a payment first
  covers lessons already held, a lesson uses the package that expires first, packages without a limit
  and credits added by hand come last. The result depends only on stored data, so it may run any
  number of times; a lesson held in time and confirmed late gives its credit back.
- "Zmień ważność" (`set_package_expiry`) moves the last day or lifts the limit. Expired lessons come
  back at once when the new day has not passed.
- An expired package is not refunded; its payment can still be taken back.
  A refund counts the same way, package by package (`20261225180000`).
- The first lesson sold on its own never expires. Packages sold before this change have no limit.

## UI surfaces

"The teacher" in this document is the teacher who runs billing: an account with the admin flag
(`canManageBilling`, `lib/access/billing-access.ts`; every write a signed-in person makes goes
through `requireBillingTeacher`). Two things run without a person and follow the teacher's stored
settings, whatever their flags: an online booking sells the first lesson, and the lesson trigger
counts from the start day.

All four surfaces exist. The pay link and invoice numbers appear once BIL-11 fills `payment_url` and `invoice_number`.

| Surface                                     | Role            | What it shows                                                                                                                       |
| ------------------------------------------- | --------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `/dashboard/settings` → "Płatności"         | admin           | Price list (add, edit, switch off), billing start date, payment term, first lesson price, transfer details                          |
| `/dashboard/users/[id]` → tab "Rozliczenia" | admin           | Balance and "Popraw saldo", ledger history, "Wystaw karnet", "Wpłata", "Cofnij wpłatę", "Zwrot", invoice number and status, "Ponów" |
| `/dashboard/billing`                        | student, parent | Balance, open packages with **Zapłać** (inFakt link), price list, balance history                                                   |
| Student / parent home                       | student, parent | "Zostały N lekcji" or "N lekcji do zapłaty" and the amount due; hidden without billing                                              |

Polish copy from day one through next-intl; amounts in zł, never `$`.

## Gaps & planned work

Ordered. Billing already works by hand and families can see it (BIL-10, shipped); BIL-11 adds invoices and the payment link.

_Shipped 2026-11-13: BIL-9 — the five tables, read-only RLS and their RLS tests._
_Shipped 2026-11-14/15: BIL-10 — balance trigger on `lessons` (rule 1) with
`rebuild_lesson_credit_entries()`, price list and billing settings under Settings → Płatności,
the student tab "Rozliczenia" (sell, "Wpłata" with transfer / cash / other, withdraw an unpaid
package, balance and history), `packagePriceCents`, the intake form in zł. Sales made before
BIL-11 carry `invoice_status = skipped` and are never invoiced retroactively._
_Shipped 2026-11-15: the student and parent side of the former BIL-12 — `/dashboard/billing`
(student's own, parent's per child with `?child=`; teachers are redirected to the student
list), the student home card (shown only once billing was used for that student) and the real
`ParentBillingCard`. Notifications stay as BIL-12._

### BIL-11 · Invoices and payment through inFakt

**Missing**: no invoice, no way to pay online.

**Approach**: `lib/invoicing/` — a self-contained REST client for inFakt API v3 (create client,
create invoice, create the payment link with `POST /v3/invoices/{id}/quick_payments.json`, read
status, mark paid). **It imports nothing from Strummy or Supabase** — it takes a buyer and line
items and returns ids — so it can move to a shared package when lesson-notes needs it; an
architecture test guards the boundary. Wiring lives in `lib/services/billing/`: first purchase
collects buyer data (a private person needs only first name, last name and city) → inFakt client
→ `billing_customers`; `createPackagePurchase` issues the document; failures follow rule 6.

Paid status arrives two ways (rule 5): the inFakt webhook `invoice_paid` (configured in the inFakt
app, signed with HMAC-SHA256 in `X-Infakt-Signature`, retried with the same `event.uuid`, sent in
the "no confidential data" mode — Strummy re-reads the invoice from the API) at
`app/api/webhooks/infakt/route.ts`, and a daily reconciliation of pending purchases in the
dispatcher, because inFakt switches a webhook off after 11 failed deliveries. A payment through
the link marks the invoice paid in inFakt automatically. The link offers bank pay-by-link and
BLIK, no cards. Development runs against the inFakt sandbox (`api.sandbox-infakt.pl/v3`).

**What exists** (part 1): `lib/invoicing/` is built and tested on recorded-shape responses, not
yet called from anywhere. `createInfaktClient(config, { fetch, logger, now })` returns `ready`
with a client, `skipped` when there is no API key (dev and CI can never issue a real invoice),
or `invalid` for a bad configuration. The client finds or creates a private-person buyer, issues
one service line as a proforma or a VAT invoice by transfer (due date = issue date +
`payment_term_days`; the `zw` rate sends the exemption reason id), reads a document by `id` or
`uuid`, lists documents (list filters such as `q[status_eq]=paid` are URL-encoded), creates the
quick-payment link and marks a document paid. `isPaid` trusts `status === "paid"` only. Every
call returns `{ ok, value | error }`; errors are typed (`unauthorized`, `not_found`,
`validation`, `no_bank_account`, `network`, `invalid_response`, `http`) with a retryable flag,
and a 422 on `bank_account` / `bank_name` becomes "No bank account configured in inFakt".
`verifyInfaktSignature` checks `X-Infakt-Signature` (HMAC-SHA256 of the raw body, constant-time).
`__tests__/architecture/invoicing-boundary.test.ts` fails if the library imports anything but
itself, `zod` and node built-ins.

**What exists** (part 2, 2026-11-28): the sale issues the document.
`lib/services/billing/invoicing.ts` builds the client from the environment;
`syncPurchaseInvoice()` (`invoice-sync.ts`) does the next missing inFakt step of one sale and is
safe to run any number of times, also concurrently — no document yet → claim the sale with one
conditional UPDATE (`pending`/`failed` → `issuing`, `invoice-claim.ts`; a run that loses the
claim does nothing) and issue it (the payer's `billing_customers` row is required, otherwise
`failed` with `missing_buyer`); a sale left `issuing` is never claimed again automatically; unpaid without a link → ask for the
quick-payment link (a refusal is not a failure: the link appears once the account has quick
payments). The invoice's payment date is the sale's `due_on`. A failure keeps the sale and sets
`invoice_status = failed` with `invoice_error = "<code>: <message>"` (`invoice-error.ts`), which
the tab shows in Polish with "Ponów" (`retryPurchaseInvoice`). The card "Dane do faktury"
(`saveBillingCustomer`) sends first name, last name, city and the profile's e-mail to inFakt,
keeps the client id and issues every sale of that payer that waited for it (the caller's own
sales; every teacher's for an admin). The family page
shows the invoice number beside an open package.

**Configuration** (names only; values live in Vercel or `.env.local`, never in the repo):

| Variable                         | Meaning                                                                                                                                         |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `INFAKT_API_KEY`                 | Without it everything is `skipped`: nothing is sent, sales start as `skipped`                                                                   |
| `INFAKT_API_URL`                 | Default production `https://api.infakt.pl/v3`; sandbox `https://api.sandbox-infakt.pl/v3`. Production is refused unless `VERCEL_ENV=production` |
| `INFAKT_DOCUMENT_KIND`           | `vat` or `proforma` — no default, the accountant's decision (BIL-7)                                                                             |
| `INFAKT_VAT_RATE`                | `23`, `8`, `5`, `0`, `zw`, `np` — no default (BIL-7)                                                                                            |
| `INFAKT_VAT_EXEMPTION_REASON_ID` | Required with `zw`; id from `GET /vat_exemptions.json` (1 = art. 113, 4 = art. 43 ust. 1 pkt 27)                                                |
| `INFAKT_PAYMENT_METHOD`          | `transfer` (default, needs a bank account in inFakt and is what the payment link needs) or `cash` (sandbox without a bank account)              |
| `INFAKT_WEBHOOK_SECRET`          | The webhook's own secret from the inFakt app (shown once); without it the route answers 500                                                     |

A key without kind or rate is `invalid`: sales are kept and their invoices fail with `config`.
Local development runs against the sandbox (Bitwarden `strummy-dev-infakt-sandbox-key-api-test`);
`npm run test:rls` drops every `INFAKT_*` so suites never reach a real account.

**What exists** (part 3, 2026-11-28): payments both ways, all through the same
`syncPurchaseInvoice()`. An unpaid sale with a document reads it back; `status === "paid"` in
inFakt → `settlePurchase()` (`invoice-settle.ts`, the database function
`settle_package_purchase`: `paid` with method `infakt` and one ledger credit in one transaction, so
neither exists without the other). A sale paid by hand ("Wpłata") →
`POST /invoices/{id}/paid.json` with the same Warsaw day; a refusal sets `failed` and keeps the
document id, so "Ponów" and the dispatcher retry. Paid status arrives three ways:

- **Webhook** `app/api/webhooks/infakt/route.ts`: echoes `verification_code` (inFakt checks the
  address before the secret exists); otherwise fails closed without `INFAKT_WEBHOOK_SECRET` (500)
  and refuses a bad `X-Infakt-Signature` (401). `invoice_paid` → the document is re-read by the
  `id` or `uuid` in the body (`infakt-webhook-event.ts`), its numeric id finds the sale, the sync
  records it. A retryable inFakt error answers 503 so inFakt retries; a document no sale knows is
  200 `ignored`. Duplicates (same `event.uuid`) are harmless because every step is idempotent.
- **Daily dispatcher job** `billing-invoices` → `syncOpenPurchaseInvoices()` (`invoice-reconcile.ts`,
  50 oldest sales that still need a step); `{ skipped }` without a key, `success: false` (dispatcher 500) on an invalid configuration.
- **"Ponów"** on the sale.

Tested end to end against the real sandbox by an opt-in suite
(`LIVE_INFAKT_SANDBOX_KEY=… npm run test:rls -- invoice-sandbox`, never in CI).

**Remaining**: the webhook in the inFakt app (needs a public `https` address: Vercel `test` or
production; Piotr adds it, clicks "Weryfikuj", stores the secret with `secret-put`); a bank
account and Autopay on the real account (#1099); then one real invoice by hand. Later: a
proforma turned into a VAT invoice after payment (if the accountant picks proformas), and
inFakt e-mailing the document (`deliver_via_email`).

**Payments that must not get lost** (2026-12-16). "Wpłata" puts an issued invoice back to
`invoice_status = pending` in the same transaction, and the sync sets `issued` after inFakt knows; a
run that dies in between is picked up by the daily job. "Anuluj" turns the payment link off
(`invoice-withdraw.ts`; `payment_url` stays until inFakt confirms, so the daily job retries) and
leaves the document in inFakt for the teacher to delete or correct. Money that arrives for a
withdrawn sale anyway makes it `paid` and credits the lessons. A payment Strummy could not record
answers 503, so inFakt delivers the webhook again.

**Files**: `lib/invoicing/*` · `lib/services/billing/{invoicing,invoice-sync,invoice-issue,invoice-payment,invoice-settle,invoice-reconcile,invoice-withdraw,invoice-purchase,invoice-error,infakt-webhook-event}.ts` ·
`app/actions/billing-invoices.ts` · `components/users/student-detail/billing/StudentDetail.Billing.{Buyer,Invoice}.tsx` ·
`app/api/webhooks/infakt/route.ts` · `app/api/cron/dispatcher/route.ts`.

**Accept**: against recorded inFakt responses — a purchase gets a number and a payment link; a
422 leaves `invoice_status = failed` and the purchase intact; a "paid" status credits the
lessons exactly once across two sync runs. One real invoice is issued by hand, with the owner's
consent, before the key reaches production.

### BIL-12 · Billing notifications

_Shipped 2026-12-25 (OpenProject #100, #4187)._ Five types on the existing engine (doc 07):

| Type                | To                               | When                                                                    |
| ------------------- | -------------------------------- | ----------------------------------------------------------------------- |
| `payment_requested` | whoever pays (student or parent) | after a sale, with the payment link or the transfer details             |
| `payment_reminder`  | the same                         | once, the day after the payment date                                    |
| `payment_received`  | teacher                          | a payment came through inFakt (not one the teacher recorded)            |
| `credits_low`       | student, copy to a linked parent | one paid lesson left or none after a held lesson, once per package      |
| `package_expiring`  | student, copy to a linked parent | 14 days and 3 days before the last day of a package with unused lessons |

- Billing does not know about notices. `lib/notifications/billing-notices.ts` reads its tables just
  before the queue is drained, so a sale withdrawn at once is never announced and the payment link is
  already there. It looks back three days: switching billing on writes to nobody about the past.
- Each notice is given once per sale and person. A waiting request is dropped when the sale is paid or
  withdrawn before the mail goes out (`outdated-reminder.ts`).
- `credits_low` stays quiet after the first lesson and while the next package waits for payment.
- `package_expiring` says how many lessons of that package would be lost (`package_expiry_amounts`, the
  calculation the daily job uses). A package valid for two weeks or less gets only the second notice; a
  last day moved by the teacher starts both again.
- The mails of all but `payment_received` obey the student e-mail switch, also when a parent pays:
  they go out only for types listed in `STUDENT_EMAIL_TYPES`.

### BIL-13 · Core flow F13 "Karnet i saldo"

_Built 2026-12-25 (OpenProject #99)._ `tests/flows/f13-billing.spec.ts`: a teacher sets the price
list, sells a package, records the payment and confirms lessons until the balance is below zero; the
student sees the same balance, the package to pay and the transfer details. It uses a teacher and a
student of its own, with inFakt `skipped`. (F12 became the own-students flow.)

### BIL-7 · Polish invoicing compliance

**Missing**: the accountant's answer on two points. The inFakt account is set to mixed VAT
sales, so the rate (or exemption basis) for guitar lessons is not obvious; and an invoice issued
before payment means an unpaid package needs a correction, where a pro-forma would not.

**Approach**: ask before the first real invoice. Both answers are configuration in BIL-11
(VAT rate / exemption reason; invoice kind), not code changes.

**Accept**: the answers are recorded in Open questions (struck through, dated).

### BIL-6 · Recurring tuition — parked

Fixed monthly tuition charged automatically. Needs a card or BLIK mandate, which inFakt's
payment link does not offer — this is the first reason to bring in Stripe. Owner decision.

### BIL-8 · Strummy charging teachers (SaaS) — parked

No pricing model and one teacher. The FAQ promises "nikt nie zostanie zaskoczony rachunkiem".
Separate payer and separate account from everything above.

_Withdrawn 2026-11-12: BIL-1 … BIL-5 described Stripe-hosted invoices billed monthly in arrears.
The owner chose prepaid packages and inFakt instead; the IDs are retired, not reused._

## Test plan

- **Unit**: `packagePriceCents` (rate override, zero rate), price parsing, balance sum.
- **Integration**: the inFakt client on recorded responses (issue, 422, paid);
  `syncPurchasePayments` never credits twice; the architecture test for `lib/invoicing/`.
- **RLS** (`npm run test:rls`, `billing.rls.test.ts`): teacher ↔ teacher and student ↔ student
  isolation; a parent reads the child's rows; `authenticated` cannot insert, update or delete;
  one credit per purchase. `billing-fields-admin-only.rls.test.ts`: only an admin writes
  `lesson_rate`, `billing_cycle` and `absence_billable`. `lesson-credit-trigger.rls.test.ts`: the trigger against the real
  database, including the start-date boundary by the Europe/Warsaw calendar day.
- **E2E** (≤ 3, Desktop Chrome): F13 (BIL-13) · the student billing page (BIL-12). Never mocked;
  inFakt is `skipped` on the dev stack and checked by hand with one real invoice.

## Open questions

1. **VAT rate or exemption basis for lessons** — accountant (BIL-7).
2. **Invoice before payment, or pro-forma first?** — accountant (BIL-7).
3. **Does inFakt's payment link offer BLIK** or only bank transfer? Unconfirmed; the account
   needs a verified bank account and the Autopay confirmation before a link is issued at all.
4. ~~Payer for minors~~ — the linked parent is always the payer and the invoice buyer; without
   one it is the student (`payerIdOf`). A sale without a document yet moves to a parent linked
   later just before it is issued (`invoice-payer.ts`): on saving the details, "Ponów" or the daily sync. _(owner's decision, built 2026-12-25)_
5. **Which calendar events are lessons?** The Google sync accepts only events created by
   Calendly; a lesson typed in by hand never reaches the balance (doc 02).
6. ~~Who pays whom~~ — students pay the teacher; Strummy charging teachers is BIL-8.
   _(2026-11-12)_
7. ~~No-shows~~ — recorded as `CANCELLED`, free unless the teacher counts them. _(2026-11-12, changed 2026-12-06)_
8. ~~`lesson_rate` unit~~ — per lesson. _(2026-11-12)_

## References

- inFakt API v3 (`https://api.infakt.pl/v3`, header `X-inFakt-ApiKey`): invoices expose
  `extensions.payments.link`, `status`, `paid_date`, `left_to_pay`.
- In repo: ADR-0001 (RLS boundary) · [02-lessons-calendar.md](02-lessons-calendar.md) (attendance
  confirmation) · [07-notifications-email.md](07-notifications-email.md) (producer registry,
  daily dispatcher) · [01-identity-access.md](01-identity-access.md) (`parent_id`,
  `guardTestAccountMutation`) · `supabase/migrations/20261113100000_billing_tables.sql` ·
  `lib/testing/rls/__tests__/billing.rls.test.ts` ·
  `components/dashboard/parent/ParentDashboard.Sidebar.tsx` (`ParentBillingCard`).
