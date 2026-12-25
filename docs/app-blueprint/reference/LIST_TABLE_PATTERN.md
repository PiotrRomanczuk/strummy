---
created: 2026-08-09
updated: 2026-12-16
---

# List & Table Pattern — the standard for every browsable collection

The songs list (`/dashboard/songs`, shipped in #694) is the reference
implementation. **Lessons, assignments, and every future collection adopt this
contract**, so that a user who learns one list has learned all of them, and a
developer who has implemented one can implement the next without re-deciding
anything.

This document is the contract. `components/songs/SongsList*.tsx` +
`components/songs/songs-list.helpers.ts` are the worked example — read them
alongside this.

> **Scope.** This governs _browsable collections_: a page whose job is to find
> one record among many. It does **not** govern dashboard widgets, admin/debug
> tables (those use the client-side `useSortableTable` hook — see
> [Client-side tables](#client-side-tables-the-other-kind) at the end), or
> anything with fewer than ~10 rows and no filtering.

---

## 1. The one rule everything else follows

> **All list state lives in the URL. The server renders from it. Nothing is
> held in client state.**

Filter, sort, page, and which record is open are query parameters. That single
decision is what makes every behaviour below fall out for free:

- **Shareable** — a filtered, sorted, page-3 view with a record open is one
  copy-pasteable link.
- **Back/forward work** — the browser history _is_ the interaction history.
- **No hydration mismatch** — the list is a React Server Component; there is no
  client store to desync.
- **Reload-safe** — refreshing keeps the user exactly where they were.

The corollary, which is the part people get wrong: **never** reach for
`useState` to hold a filter, a sort direction, or a selected row. If it changes
what the user sees in the list, it is a URL parameter.

---

## 2. The URL contract

### Parameter vocabulary

| Param      | Meaning                                          | Omitted when      |
| ---------- | ------------------------------------------------ | ----------------- |
| `search`   | Free-text query across the row's identity fields | empty             |
| `sort`     | Sort key + direction (see below)                 | it is the default |
| `page`     | 1-based page number                              | `1`               |
| _(domain)_ | Domain-specific facets                           | unset             |

Domain-specific facets today: songs use `level`, `key`, `author`, `category`.
Lessons and assignments will use their own (e.g. `status`, `student`) — the
mechanism is identical, only the names differ.

**Omit defaults from the URL.** `?sort=newest&page=1` and `` are the same view,
so only one of them should be reachable. This keeps shared links short and stops
two URLs rendering identically (bad for caching and for tests).

### `buildHref` is the only place URLs are built

Every domain gets exactly one `buildHref(next, current)` in
`<domain>-list.helpers.ts`. Every link in the list — sort headers, pagination,
tabs — goes through it. No component
concatenates a query string itself.

```ts
export const buildHref = (next: Partial<ListFilters>, current: ListFilters): string => {
  const merged = { ...current, ...next };
  // Any change other than `page` resets pagination.
  const resetsPage = !('page' in next);
  const params = new URLSearchParams();
  /* …set each param, skipping defaults… */
  const page = resetsPage ? 1 : merged.page;
  if (page > 1) params.set('page', String(page));
  const qs = params.toString();
  return qs ? `${BASE_PATH}?${qs}` : BASE_PATH;
};
```

**The pagination-reset rule earns its comment.** Changing a _filter_ while on
page 7 must return to page 1 — page 7 of the new result set is usually empty,
which reads as "no results" and is the single most common list bug. `page`
itself obviously does not reset.

### Parsing is defensive, at the route

The route owns validation. Query strings are user input and arrive as
`string | string[] | undefined`.

- Whitelist enums through a `Set`; anything unrecognised falls back to the
  default rather than reaching the query layer.
- `sort` falls back to the domain default (songs: `newest`).
- `page` falls back to `1` unless it is a positive integer.
- Take the first value of a repeated param (`?sort=a&sort=b` → `a`).

```ts
const pickString = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

const parseSort = (v: string | string[] | undefined): ListSort => {
  const raw = pickString(v)?.toLowerCase();
  return raw && SORTS.has(raw as ListSort) ? (raw as ListSort) : 'newest';
};
```

A bad `sort` value must never reach Postgres — that is how you turn a typo in a
URL into a 500.

---

## 3. Behaviours

### 3.1 Filtering

- **Selects apply immediately** on change (`router.push`).
- **Text inputs debounce ~350 ms** and use **`router.replace`**, not `push`.
  Replace is deliberate: typing "beatles" one letter at a time must not leave
  seven history entries the user has to press Back through.
- **No Apply button.** The list is the feedback.
- Every filter change resets to page 1 (via `buildHref`).
- Filter counts (level chips, category tabs) are computed **ignoring their own
  filter** but respecting the others — so a user sees how many rows each option
  holds _before_ switching to it. A count that reads `0` for every option except
  the active one is the bug this prevents.

### 3.2 Tabs (a facet with few, data-derived values)

- "All" always leads and carries the unfiltered total.
- Remaining tabs come **from the data**, not from an enum, when the field is
  free text (songs' `category`). Sort by count.
- Clicking the active tab **clears** it — tabs toggle, they do not trap.
- `role="tablist"` / `role="tab"` / `aria-selected`.

### 3.3 Sorting

- Column headings are links, not buttons — sort is navigation.
- Each sortable column maps to an **`[asc, desc]` pair**; clicking an inactive
  column applies `asc`, clicking the active one flips direction.
- The active column shows a direction arrow (`↑` / `↓`) and takes the accent
  colour (`var(--gold-2)`).
- Not every column is sortable. Derived/aggregate columns (songs' "learning"
  count, mastery bar) are not — do not fake it.

```ts
const SORT_PAIRS: Record<SortableCol, [ListSort, ListSort]> = {
  title: ['title', 'title_desc'],
  author: ['author_asc', 'author_desc'],
  added: ['oldest', 'newest'], // reuses the existing default pair
};
```

**Keep legacy sort values working.** Songs' `newest`/`oldest`/`title` predate
the sortable headers and are in people's bookmarks; the `_asc`/`_desc` pairs
were added _alongside_ them rather than replacing them. Do the same when
retrofitting an existing list.

> **Known divergence — one param or two?** Songs encode direction into the sort
> value (`sort=title_desc`). Assignments use two params (`sort=title&dir=desc`).
> Both are defensible: two params stay orthogonal and do not double the enum
> per column; one param is what let songs keep its legacy values. **Neither is
> mandated here**, and converging them is not a prerequisite for adopting
> anything else in this document. Revisit only when a third list makes the
> inconsistency actually cost something.

### 3.4 Pagination

- Server-side. Page size is a named constant per domain (`SONGS_PAGE_SIZE = 50`).
- Renders **nothing** when `totalPages <= 1`.
- Prev / "Page X of Y" / Next. Disabled ends use `aria-disabled` plus
  `pointer-events: none` and reduced opacity — the link stays in the DOM so the
  control does not jump around as you page.
- No numbered page links. They cost layout and buy little at this scale.
- A page past the end is a normal request (an old link, or the last row of the
  last page was deleted) and PostgREST answers it with an error. Songs show the
  last page there is; never let it reach the error screen.
- Rows that tie in the sort need a second key, or Postgres may put one on two
  pages and another on none. `applySortAndPagination` adds the id.

### 3.5 Clicking a record — the detail page

A row click **navigates to the record's detail page** (`/dashboard/<domain>/<id>`).
Because the list keeps all its state in the URL, Back returns to the same
filters, sort and page.

_Until 2026-12-16 songs and lessons opened a slide-in panel at `?selected=<id>`
instead. It was removed after testing (OpenProject, Strummy): opening a row
scrolled the list to the top, the desktop panel was not sticky, Escape and
focus did not work, ✕ was 28 px on phones, and only two lists had it, so each
of them kept two views of one record. Old `?selected=<id>` links redirect to
the detail page._

#### Row markup: the stretched-link trick

A row is a grid of cells with **one absolutely-positioned `<Link>` stretched
across all of them**, carrying `aria-label={title}`. Cells sit above it with
`pointer-events: none`; any interactive cell (a per-row action button)
re-enables `pointer-events: auto`.

```tsx
<DataListRow template={TEMPLATE} href={`/dashboard/<domain>/${row.id}`} label={title}>
  {/* cells — pointer-events: none */}
  {action && <DataListActionCell>{action}</DataListActionCell>}
</DataListRow>
```

**Why not wrap the row in a `<Link>`?** Because a `<button>` inside an `<a>` is
invalid HTML and every click on the button would also navigate. This layout is
the reason the row can carry a "want to learn" button at all.

**Consequence for anyone selecting rows (tests included):** the row link has
**no text** — the visible title lives in a sibling cell. `a:has-text("Title")`
matches nothing. Select by accessible name: `getByRole('link', { name: title })`.

### 3.6 Empty states

Distinguish the two cases, because the user's next action differs:

- **Filters active, nothing matched** → "No <things> match" (implying: relax a
  filter).
- **The collection is genuinely empty** → "No <things> yet" (implying: create
  one).

```tsx
const hasFilters = Boolean(filters.search || filters.status /* … */);
return hasFilters ? emptyNoMatch : emptyNoRows;
```

### 3.7 Responsive — the phone is a second shape, not a squeeze

**One breakpoint: 860px.** The grid collapse and the header hiding both key off
it. Splitting them produces states nobody designed.

The layout is CSS, not a React branch. Server components cannot read a viewport,
and a JS breakpoint hook would flash the wrong shape on first paint. Everything
below is a class the component opts into; the media queries live in
`app/design-tokens.css`.

#### Desktop (≥ 861px)

- A CSS grid whose column template is a **named constant** shared by the header
  row and the data rows, so they cannot drift apart. Two variants — with and
  without the trailing action column.

#### Phone (≤ 860px)

- The grid collapses to one column and the desktop cells hide.
- **Column headers hide entirely.** They label columns that no longer exist.
- The row keeps two things beside the title:
  - a **combined meta line** (`mobileMeta`) standing in for the hidden cells —
    the two or three fields that identify the record, e.g. `artist · key`;
  - a **trailing block** (`mobileTrail` + `mobileSplit`) carrying the one or two
    _numbers_ a user scans for. Without it a collapsed row is a title and a grey
    line, which reads as a card rather than a list item.

`mobileTrail` renders for **every** viewer, even when the data behind it is
role-scoped. Songs show mastery only to staff (RLS scopes learner summaries) but
always show the learner count — a block that vanishes for some roles reads as a
different component, and a row that changes silhouette by role is harder to
scan, not simpler.

#### Two failure modes worth knowing

Both were shipped before being caught:

- **A same-element class does not match a descendant selector.**
  `.ui-datalist-grid .ui-datalist-desktop` never hid the column-header strip,
  because that element carries _both_ classes. Every list rendered a stack of
  column labels above its collapsed rows. Rules that hide "desktop-only" things
  need the element form as well as the descendant form.
- **A layout bug is invisible to jsdom.** Unit tests assert classes; only a real
  viewport proves the shape.

---

## 4. File layout per domain

Mirror this structure; the names are load-bearing (`C6` in
`npm run check:structure` enforces the shapes).

```
components/<domain>/
├── <Domain>List.tsx              # orchestration: filters → header+rows → pagination
├── <Domain>List.Header.tsx       # sortable column headings
├── <Domain>List.Row.tsx          # one row (stretched link + cells)
├── <Domain>List.Filters.tsx      # server-rendered filter bar shell
├── <Domain>List.FiltersForm.tsx  # 'use client' — the inputs that push/replace
├── <Domain>List.Pagination.tsx
├── <domain>-list.helpers.ts      # buildHref + option constants  ← the contract
└── <domain>-row.styles.ts        # COLUMNS_CLASS + cell styles
```

And the query layer:

```
lib/services/<domain>-list-queries.ts   # Filters/Sort types, PAGE_SIZE, breakdown counts
```

**What is shared vs. copied.** Shared primitives live in `components/shared/`
(the URL/sort/pagination mechanics and `DataList`). The `Row` stays
per-domain: its columns have nothing in common across domains, and forcing them behind one generic `<DataList columns={…}>` would
reintroduce exactly the over-abstraction `structure.md` was written to stop.
Duplicating a 40-line row component across three domains is the cheaper mistake.

---

## 5. E2E contract

Every list ships Playwright coverage of these, **for each role that can reach
it** (admin / teacher / student — see `.claude/rules/playwright-testing.md`):

| #   | Behaviour                                                             |
| --- | --------------------------------------------------------------------- |
| 1   | Row click opens the detail page; Back returns to the same list view   |
| 2   | A filter/tab narrows the list and resets to page 1                    |
| 3   | A sortable header reorders, and clicking again reverses               |
| 4   | Role differences: student-only action present, edit link absent, etc. |
| 5   | At 390×844: headers hidden, meta line and trail visible               |

Behaviour 5 needs a **real viewport** — the layout is CSS, so jsdom can only see
the classes.

**Selector rules** — the ones that break every time:

- Rows: `getByRole('link', { name: <title> })`. Never `a:has-text(…)` (the link
  has no text).
- An unscoped `a[href^="/dashboard/<domain>/"]` also matches "New" and nav
  links; scope it to `.ui-datalist-linkrow`.

Seed a record with known values inside the test and delete it in `finally` —
`.first()` on a shared list races against every other spec.

---

## 6. Adoption checklist

- [ ] All state in the URL; nothing in `useState`
- [ ] One `buildHref`; every link routes through it
- [ ] Defaults omitted from the query string
- [ ] Filter change resets `page`
- [ ] Route parses defensively, whitelists enums, falls back to defaults
- [ ] Selects push; text debounces + `replace`
- [ ] Facet counts ignore their own filter
- [ ] Sortable headers are links with `[asc, desc]` pairs + direction arrow
- [ ] Legacy sort values still resolve
- [ ] Pagination hidden at ≤ 1 page; ends `aria-disabled`
- [ ] Row = stretched link with `aria-label`, cells `pointer-events: none`
- [ ] Row click opens the detail page
- [ ] Empty state distinguishes "no match" from "none yet"
- [ ] Mobile: one column, combined meta line, **and** a `mobileTrail` block
- [ ] Mobile: `mobileTrail` renders for every role, even when its data is scoped
- [ ] Mobile: column headers hidden (check the element form of the CSS rule)
- [ ] Grid template shared between header and rows
- [ ] E2E: the 5 behaviours above, per role
- [ ] `npm run check:structure` clean

---

## Client-side tables — the other kind

Admin and debug tables (`ImportLogsTable`, `AIGenerationHistory.Table`,
`StudentHealthTable`, the debug panels) sort **in the client** via
`hooks/useSortableTable.ts` feeding `DataList` column `sort: { direction, onSort }`
(shipped in #689, rendered on `DataList` since 2026-12-10). That is correct for them and must not be "upgraded":

- They hold tens of rows, already fully loaded — a round trip to re-sort would
  be strictly worse.
- They are operator tools. Nobody shares a link to page 3 of the import log.

**The dividing line:** if the collection is paginated server-side, or a user
would ever share a link to a particular view of it, it follows this document.
Otherwise `useSortableTable` is the right tool.

---

## See also

- `components/songs/` — the reference implementation
- [UI_STANDARDS.md](UI_STANDARDS.md) — tokens, spacing, typography
- [../91-testing-strategy.md](../91-testing-strategy.md) — how any of this gets proven
- [../../../.claude/rules/structure.md](../../../.claude/rules/structure.md) — why the shared/copied split is drawn where it is
