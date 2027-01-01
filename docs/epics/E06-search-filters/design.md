---
status: approved # draft | approved (set by /build-epic)
updated: 2026-12-23
---

# E06 technical design

| **Author** | architect |
| --- | --- |
| **Status** | see `status:` above |
| **Date** | 2026-12-09 |
| **Reviewer** | the user (approves by running `/build-epic`) |

## Objective

Turn `/` into the search page: anyone finds a published safety page by name, manufacturer or model and narrows the list with five filters (US1, US2), admins delete from a result row (US13), and the results never show anything unapproved or deleted (R1, M3). Prove the 3-second goal with a seeded, timed browser test (NFR1, M1, M2), accept accessibility (NFR3, M5) after fixing S04.4 F1, F2 and S05.3 B2, and close mobile (NFR2) with a 375 px check of every screen.

## Background

E04 and E05 built everything search reads: `instruments.published_revision_id` points at the one approved revision the public may see (I1, I2), hazards and protective equipment are child rows of a revision, and a deleted page's rows are gone (D16, E05-D1). `PublishedInstrumentsQuery` is the only public read of page content and already serves `GET /instruments/:slug` and the photo check (I11). Photos of published pages are public at `/api/photos/:id`. `/` is still the E01 placeholder (lab rooms and hazard types). `DeletePageConfirmation` and `DELETE /api/admin/instruments/:slug` exist (S05.3). The e2e stack starts from an empty `labsafe_test` with one setup admin (`BootstrapAdminService` creates it only when no admin exists) and has no seed. Missing: the search endpoint, the search page, the seed and the timed test.

## Requirements

US1, US2, NFR1, NFR2, NFR3, and the search parts of R1, M3 and US13. Criteria C1–C19, the rules and the open questions with the options chosen: [epic.md](epic.md).

## Design

```mermaid
flowchart LR
  subgraph Browser
    SP["/ SearchPage<br/>URL ?q= plus repeated<br/>category, labRoomId, hazard,<br/>protectiveEquipment, hazardLevel"]
    PP["/instruments/:slug"]
  end
  SP -->|"GET /api/instruments?…"| C[InstrumentsController]
  C -->|"InstrumentSearchQuery (Zod)"| Q[PublishedInstrumentsQuery.search]
  Q -->|"instruments ⨝ published revision ⨝ lab room<br/>IN (…) per filter + EXISTS hazard / PPE"| DB[(PostgreSQL)]
  SP -->|"img /api/photos/:id (lazy)"| PH[PhotosController]
  SP -->|"result link"| PP
  SP -->|"admin: DELETE /api/admin/instruments/:slug"| D[InstrumentDeletionService E05]
```

```mermaid
sequenceDiagram
  participant B as Browser (SearchPage)
  participant C as InstrumentsController
  participant Q as PublishedInstrumentsQuery
  participant DB as PostgreSQL
  B->>B: Enter or "Search" (or a box is ticked or cleared): URL ?q=…&… (replace)
  B->>C: GET /api/instruments?q=rotary&hazardLevel=MEDIUM&hazardLevel=HIGH
  C->>C: parse InstrumentSearchQuery (q one trimmed string;<br/>each filter one or more list values) else 400
  C->>Q: search(query)
  opt labRoomId given
    Q->>DB: every room id exists? else 400 VALIDATION_FAILED (labRoomId)
  end
  Q->>DB: one SELECT from instruments joined through published_revision_id, status APPROVED,<br/>ILIKE escaped pattern, per filter IN (values) or EXISTS … IN (values), ORDER BY lower(name), slug
  DB-->>Q: rows (slug, name, photo_id, room, hazard_level)
  Q-->>B: 200 InstrumentSearchResults { items }
  B->>B: status "N safety pages" (announced, focus unchanged)
```

## Technical implementation

### Data models

No new table, column or migration (E06-D2). Search reads only these existing tables:

```mermaid
erDiagram
  instruments ||--|| instrument_revisions : "published_revision_id (I2)"
  instrument_revisions }o--|| lab_rooms : "lab_room_id"
  instrument_revisions ||--o{ revision_hazards : "PK (revision_id, hazard_type)"
  instrument_revisions ||--o{ revision_protective_equipment : "PK (revision_id, equipment_item)"
```

| Rule (epic.md "Rules") | Enforced by |
| --- | --- |
| Only published pages, as their live version (R1) | The query starts from `instruments` and joins the revision **through `published_revision_id`** with `status = 'APPROVED'` (as `findBySlug`). A pending or rejected update is never joined, so its name, photo, category, room, level, hazards and PPE can't match or show. Deleted pages have no rows (D16) |
| Same results for everyone | The route is `@Public()` and the query takes no caller; the controller never reads `@CurrentUser()` |
| Text matches name, manufacturer or model, any case, characters as typed | Zod trims `q` (only spaces → no text); the service builds `%<escaped>%` with `\`, `%` and `_` escaped (`like-pattern.ts`, unit-tested) and binds it as a parameter to `ILIKE … ESCAPE '\'` |
| Hazard type and PPE filters match the live version's items | `EXISTS` on `revision_hazards` / `revision_protective_equipment` of the published revision. "No significant hazards" and "standard lab attire only" have no child rows, so they never match |
| Several values per filter: any of them within a filter, every filter and the text together | Each given filter adds one `AND` term: `IN (…)` of its values for category, room and level, `EXISTS … IN (…)` for hazard and PPE, so a page matching two values is listed once (no join fan-out) (E06-D5) |
| A value outside the lists is refused, nothing returned, even next to valid ones | Zod: each filter is an array of the shared enum (I5) or `z.uuid()`; one bad value, an empty value or more than `FILTER_VALUES_MAX` values fails the whole query → 400 `VALIDATION_FAILED`. Duplicates count once. Room ids: one primary-key lookup of all given ids before the search; any unknown → 400 |
| Alphabetical, all on one page | `ORDER BY lower(name), slug`; no limit (≤ about 100 pages, PRD §7) |

### API layer

New shared items in `packages/shared/src/schemas/instruments.ts` (exact fields in S06.1 and S06.2 "API contract"): `InstrumentSearchQuery`, `InstrumentSearchResult`, `InstrumentSearchResults`, `SEARCH_TEXT_MAX` (200), `FILTER_VALUES_MAX` (50).

**Query shape (E06-D5):** `q` is one value. Each filter may repeat: `?hazardLevel=MEDIUM&hazardLevel=HIGH`. Express 5's default `simple` parser gives a string for one value and an array for several, with no `[]`, nested or comma syntax; the schema turns one value into a one-item list. The web writes the address and the request with `URLSearchParams.append` and reads them with `getAll`, so both use the same shape.

| Method | Path | Who may call | Request → Response | Errors |
| ------ | ---- | ------------ | ------------------ | ------ |
| GET | /api/instruments | Public (anyone, same answer) | query `InstrumentSearchQuery` (`q` once; `category`, `labRoomId`, `hazard`, `protectiveEquipment`, `hazardLevel` each repeatable; all optional) → 200 `InstrumentSearchResults { items: [{ slug, name, photoId, labRoom, hazardLevel }] }` | 400 `VALIDATION_FAILED` (text over 200 characters, `q` given twice, a value outside a list even beside valid ones, an empty value, more than 50 values in one filter, an unknown room) |
| DELETE | /api/admin/instruments/:slug | Admin | unchanged from S05.3 | unchanged |

Module: `search` is a second method of `PublishedInstrumentsQuery` (`instruments/`), which keeps every public read of page content in one class (I1); `InstrumentsController` gains `@Get()`; `LabRoom` joins `InstrumentsModule`'s `forFeature` (entity only, no module import); the row mapper is `instrument-search-result.response.ts`. One query, no loop; only the five shown columns are selected.

### UI layer

| Route | Who sees it | Loading | Empty | Error | Success |
| ----- | ----------- | ------- | ----- | ----- | ------- |
| `/` (`src/pages/search/`, replaces `src/pages/home/`) | everyone | `status` "Searching…"; rooms: "Loading filters…" in the panel | "No safety pages match your search." (text or a filter given) · "No safety pages yet." (nothing given) | `alert` "Couldn't load, try again." + "Retry"; box and ticked boxes keep their values; rooms: `alert` "Couldn't load the filters, try again." + "Retry" inside the panel | h1 "LabSafe", search form, "Filters" / "Filters (n)", "Clear all", `status` "N safety pages", rows; admins: "Delete page" per row, then `status` "<name> was deleted." |
| `/instruments/:slug`, the preview and the safety page form | as before | as before | as before | as before | each GHS pictogram image has its name as alt; the visible name next to it is `aria-hidden`, so it is read once |
| every other route | as before | as before | as before | as before | Escape closes an open delete or request-deletion confirmation wherever the focus is (S05.3 B2) |

- **State in the address** (E06-D3): `q` and the five filters (repeated keys) are the URL's query; the box and the checkboxes read it through one pure helper, `search-query.ts`, that also builds the request. Enter, "Search", ticking or clearing a box and "Clear all" write it with `replace`, so Back from a safety page restores the same search from the cache (open question 7). A filter change also applies the text in the box (the form reports it with `onDraftChange`). Hook `useInstrumentSearch(params)` in `src/api/instruments.ts` takes the address's raw string lists (`InstrumentSearchParams`), unvalidated, so a bad hand-written value is refused by the server (S06.2 AC6); key `['instrument-search', params]`, `networkMode: 'always'`, no retry, so offline fails at once.
- **Result rows:** name as an h2 link, photo `loading="lazy"` with fixed size and alt "Photo of <name>", "Lab room: <name> (<code>)", `HazardLevelBadge`. One `role="status"` region holds "Searching…", then the count or the empty text, so each new search or filter is announced without moving focus.
- **Filters** (E06-D5): a "Filters" disclosure button (`aria-expanded`, `aria-controls`) at every width, closed on load unless the address holds an active filter, so the box and the first result fit the 375 px first screen (open question D). Its text counts active filters, not values: "Filters (2)". The panel starts with "Clear all" (only while a filter is active; afterwards the focus goes to "Filters"), then five groups, each the shared `ChoiceGroup` (a `fieldset` with its `legend`) of `Checkbox`es in list order, two columns from `sm`; no "Any": nothing ticked means the filter is off. Rooms from `useMetaLists` as "<name> (<code>)".
- **Pictograms** (open question E): `PictogramList` and `HazardsSection` give each GHS image `alt="<name>"` and hide the printed name from screen readers, so it is read once and a checkbox keeps the accessible name "Flammable". Photos keep "Photo of <name>".
- **Delete in a row:** `DeletePageConfirmation` (heading level 3) gains an optional `onNotFound`; the page shows the outcome in its own focused `status`, because the row leaves. `useDeleteInstrument` also invalidates `['instrument-search']`.

### Testing

- **Unit:** the search schemas (trim, `q` twice, length; one value or several per filter, duplicates, one bad value among good, empty value, the cap); `likePattern`; the web's `search-query.ts`.
- **Integration** (`search.int.test.ts`, `search-filters.int.test.ts`, `search-leaks.int.test.ts`): matching, order, `%`/`_`, each filter with one and two values, all five together, a page listed once when it matches two values, the 400s; M3 leak cases for text **and** every filter: pending and rejected new page, pending and rejected update (name, manufacturer, category, room, level, hazard, PPE, photo), approved update, deletion request, deleted page; identical bodies for anonymous, pending, rejected, contributor author and admin.
- **Web** (MSW): every state of the UI table, URL sync with repeated keys, Back, "Filters (n)", announcements, focus, the row delete and its failures, Escape from outside, pictogram alts.
- **e2e, both widths:** search, filter and delete-from-search journeys with R1 cases in the browser; a keyboard-only journey; the timed M1/M2 test on the seed; every screen at 375 px; C17. **By hand:** Lighthouse (M5) against `pnpm qa:serve`, recorded in `qa.md`.

## Additional considerations

### Privacy

No personal data in results: no author, approver, email or note. Search terms are not stored or logged.

### Security

`q` is a bound parameter, never concatenated; its wildcards are escaped. Results render as text (React), so a name can't inject markup. The endpoint returns only the five public fields, the same for every caller, so it can't reveal that a pending update or a deletion request exists. Photo URLs in results are already public (I11). GET needs no origin check; the delete keeps E05's guards.

#### Who may do what

| Endpoint or screen | anonymous | pending, rejected | contributor (also the author) | admin |
| ------------------ | --------- | ----------------- | ----------------------------- | ----- |
| `GET /api/instruments`, `/` search and filters | ✓ | ✓ | ✓ | ✓ |
| "Delete page" in a result row | ✗ hidden | ✗ hidden | ✗ hidden | ✓ |
| `DELETE /api/admin/instruments/:slug` | ✗ 401 | ✗ 403 | ✗ 403 | ✓ |

### Performance

One SQL statement per search over at most about 100 instruments, joined by primary keys; the child-table `EXISTS` use their composite primary keys. Result photos load lazily with a fixed box, so the first screen fetches only a few. M2 and M1 are measured by `e2e/tests/search-speed.spec.ts` on at least 50 seeded pages with realistic photos (about 1600 px, re-encoded by the server).

### Deployment

No migration, setting or dependency. `pnpm e2e` gains a Playwright setup project that seeds through the app's API, and `pnpm qa:serve` runs the same seed before printing its address; both only use `labsafe_test` (E06-D4). The development database is not seeded. Lighthouse runs by hand with `npx`, not as a dependency. Design doc §7 and D9 now say "no trigram index" (E06-D2) and §9 describes the seed (done at `/complete-epic`, 2026-12-23).

## Decisions

| # | Decision | Why | Options considered |
| --- | -------- | --- | ------------------ |
| E06-D1 | Search is `PublishedInstrumentsQuery.search`, starting from `instruments` and joining only through `published_revision_id`; it takes no caller | R1 holds by construction for text, every filter and the row's photo and badge; everyone gets the same answer (no role branches to forget); the E07 assistant can reuse it | A separate search service reading revisions with a status filter (one wrong join leaks a pending update) |
| E06-D2 | No search index and no migration: `ILIKE` with an escaped pattern | At ≤ 100 rows PostgreSQL scans faster than it reads a trigram index, so the index would cost a migration and an extension for nothing; M2 measures it; adding it later is cheap. An exception to "a `WHERE` column gets an index" (`apps/api/CLAUDE.md`) | `pg_trgm` GIN index (design doc §7, D9); full-text search (no substring match) |
| E06-D3 | The search lives in the URL query, written with `replace` | Back restores text, filters and results with no global state; a search can be linked; the browser history stays short | React state (lost on Back); `sessionStorage`; a history entry per search |
| E06-D4 | The ≥ 50-page seed goes through the running test app's HTTP API in a Playwright setup project (and `qa:serve`), not SQL in `prepare-test-db` | Photos go through the real re-encoding; the setup admin still comes from `BootstrapAdminService` (it skips when an admin exists); integration tests stay empty; no database command | SQL or TypeORM inserts in `prepare-test-db` (needs its own admin and photo bytes, and runs before every integration test too) |
| E06-D5 | Several values per filter travel as repeated query parameters (any value within a filter, every filter and the text together) and are chosen with native checkboxes in a `fieldset` per filter | Repeated keys are what Express 5's default parser and `URLSearchParams.getAll` already speak, so no custom parsing; `IN (…)` and `EXISTS … IN (…)` keep one statement with bound values; checkboxes in a named group are the accessible, phone-friendly multi-choice control and reuse the form's shared inputs | Comma-separated values (custom splitting); `a[]=` with the `extended` parser (more attack surface); `<select multiple>` (hard on phones and with a keyboard); toggle buttons with `aria-pressed` |

## Risks

- **Full photos as thumbnails:** a row downloads the whole re-encoded photo (about 300 KB). Mitigation: lazy loading with a fixed box; a thumbnail size is a later change in `PhotosService` if Lighthouse or M1 complain.
- **Timing noise on a busy laptop** can fail the M1/M2 gate. Mitigation: p95 of 20 runs, measured by polling each animation frame (no back-off), a warm-up search not counted.
- **Shared e2e database:** other specs publish "Rotary evaporator <unique>" pages; the seed avoids "Rotary evaporator", and timed queries match exactly one seeded page.
- **A long filter panel on a phone** (about 45 boxes with the rooms). Mitigation: the panel is closed by default, "Clear all" sits first, each group is a named `fieldset`, two columns from `sm`.
- **A same-count change may not be re-announced** by some screen readers when a cached result is shown. Mitigation: the status region passes through "Searching…" on every uncached search; checked by hand with VoiceOver.

## Stories

1. [S06.1 Search safety pages by name](S06.1-search-by-name/story.md) · C1, C2, C5, C6–C9 (text), C18 (search journey), C19 · depends on: none
2. [S06.2 Filter the results](S06.2-filters/story.md) · C1 (filters), C3, C4, C6, C7, C9 (filters), C13 (count), C18 (filter journey), C19 · depends on: S06.1
3. [S06.3 Delete a page from the search results](S06.3-delete-from-search/story.md) · C9 (browser), C10, C16, C13 (admin), C18 (delete journey), C19 · depends on: S06.1, S06.2 (filter check)
4. [S06.4 Find the right page within 3 seconds](S06.4-search-speed/story.md) · C11, C19 · depends on: S06.1
5. [S06.5 Accessible and phone-friendly everywhere](S06.5-accessibility-mobile/story.md) · C12, C13, C14, C15, C17, C18, C19 · depends on: S06.2, S06.3, S06.4

## References

- Design doc §3 (I1, I2, I5, I11), §6.2, §7, D9, D16; [E05 design](../E05-updates-deletion/design.md) E05-D1; S04.4 [review](../E04-review-publish/S04.4-form-messages/review.md) F1, F2; S05.3 [qa](../E05-updates-deletion/S05.3-delete-page/qa.md) B2; S05.1 [review](../E05-updates-deletion/S05.1-suggest-update/review.md) F2.
- [PostgreSQL pattern matching, `LIKE … ESCAPE`](https://www.postgresql.org/docs/15/functions-matching.html); [pg_trgm](https://www.postgresql.org/docs/15/pgtrgm.html).
- [Playwright project dependencies](https://playwright.dev/docs/test-projects), [global setup](https://playwright.dev/docs/test-global-setup-teardown), [webServer](https://playwright.dev/docs/test-webserver).
- Announcing result counts: [Scott O'Hara, dynamic results](https://www.scottohara.me/blog/2022/02/05/dynamic-results.html), [ARIA live region practices](https://mgifford.github.io/ACCESSIBILITY.md/examples/ARIA_LIVE_REGIONS_BEST_PRACTICES.html), [GOV.UK search accessibility](https://technology.blog.gov.uk/2014/08/14/improving-accessibility-on-gov-uk-search/).

## Open questions

All decided by the user on 2026-12-11. None is open.

A. **No trigram index** (E06-D2), against design doc D9. *Decided: "no search index".* No migration; M2 measures it.
B. **`pnpm qa:serve` seeds the 50 pages too**, so Lighthouse and the QA checks have data. *Decided: "yes, qa:serve seeds the 50 test pages".*
C. **What a filter change does with unsubmitted text in the box.** *Decided: the chosen option kept.* It applies that text too, so the results always match what's on screen.
D. **Filters behind a "Filters" button at every width**, closed unless a filter is active. *Decided: "filters behind a Filters (n) button at every width".*
E. **Alt texts.** *Decided: "pictograms get their name as alt text, as C13 says".* Each GHS image has its name as alt and the printed name is hidden from screen readers, so it is read once (UI layer). Photos keep "Photo of <name>" (chosen option kept).
F. **An unknown lab room id** in the address. *Decided: the chosen option kept.* 400, like any value outside a list, also next to known ids.

## Changes

- 2026-12-11 · `/design-epic` revision after the user's answers (epic.md "Changes"). Several values per filter (E06-D5): repeated query parameters, `IN (…)` within a filter and `AND` across, one bad value refuses the query, `FILTER_VALUES_MAX`, checkbox groups instead of selects, "Filters (n)" counts active filters, focus after "Clear all" on "Filters". GHS pictograms get their name as alt with the printed name hidden from screen readers (E). Open questions A–F marked decided; no index (A), `qa:serve` seeds (B) and filters behind the button at every width (D) were already the chosen options. No migration.
- 2026-12-23 · `/complete-epic`, as built (from the tickets' implementation notes; no decision and no acceptance criterion changed). API: `q` is trimmed before the 200-character check and any array for `q` is refused; the row mapper takes the flat selected row (`InstrumentSearchRow`); `PublishedInstrumentsQuery` also injects the `Instrument` and `LabRoom` repositories, and room ids are checked with one `countBy`. Web: `useInstrumentSearch` takes the address's raw lists (`InstrumentSearchParams`), the draft text reaches the page through `onDraftChange`, the box follows the address by adjusting state during render, and the form submits the field's `FormData` value; both confirmations listen for Escape on the document while open and not busy. Tests: the web test setup copies jsdom form fields into Node's `FormData` (React Router 8 transitions); the seed refuses any address but the test copy on :4100, skips when its first page is listed, and its setup project allows 180 s; `e2e/helpers/review.ts` exports its request helpers and its page options gain category, room, level, pictograms and the two "none" flags; one timed spec per width covers S06.4 AC3 and AC4. Lighthouse scored 100 on both pages before any change, so its only fixes are the pictogram alts (open question E). Deployment: design doc §7, D9 and §9 updated.
