---
id: E06
title: Search and filters
status: done
covers: [US1, US2, NFR1, NFR3, NFR2]
depends_on: [E04]
branch: epic/E06-search-filters
updated: 2026-12-23
---

# E06 Search and filters

## Goal

A student finds the right safety page within 3 seconds, on a phone or a desktop, and search never shows anything an admin hasn't approved. Search, the safety page and the rest of the app can be used with a keyboard and a screen reader.

## Requirements

| Requirement | In this epic | Roles | The user sees |
| ----------- | ------------ | ----- | ------------- |
| US1 Search instruments by name | The home page (`/`) becomes the search page. Anyone, with no login, searches the published pages by name, manufacturer or model, ignoring upper and lower case. With nothing typed, it lists every published page (open question 1). | Everyone (anonymous visitor, any account) | A search box with "Search". A list of results, each with the instrument's name (a link to its page), its photo, its lab room and its hazard level badge (word and icon), and the number of results ("12 safety pages"). "No safety pages match your search." when nothing matches. |
| US2 Filter by category, lab room, hazard type, PPE and hazard level | Five filters, each allowing several values: a page matches a filter if it has any of the chosen values (open question 3). Filters combine with each other and with the search text. | Everyone | A "Filters (2)" button, at every width, showing how many filters are active and opening five labelled filters that offer exactly the §4.2 lists and the lab rooms. "Clear all", which clears every filter in one click. |
| NFR1 Speed | Measured, as PRD §5 describes, by a timed browser test with at least 50 seeded pages: results within 1 s (M2) and the opened page fully shown within 3 s (M1), p95. | Student | `pnpm e2e` prints the two p95 times and fails if either is over its target. |
| NFR3 Accessibility | Accepted in this epic. WCAG 2.1 AA basics on the search page and the safety page, measured by Lighthouse (M5), plus the three accessibility gaps left by E04 and E05. Hazard information is never shown by colour alone, and every image has alt text. | Everyone | Search, filters, results and deleting work with the keyboard alone, with visible focus. A screen reader hears the number of results after each search or filter change. |
| NFR2 Mobile | The final check: every screen of the app at 375 px, with no sideways scrolling. | Everyone | At 375 px, the search box and the first result are visible without scrolling while the filters are closed. |

This epic also proves what E04 and E05 left to search (see the PRD acceptance log, E04 and E05):

- **R1 and M3:** search never finds a pending or rejected page, text or values that exist only in a pending or rejected update, or a deleted page. R1 is accepted only after E07 proves the same for the assistant.
- **US13:** a deleted page is gone from search, and admins see "Delete page" in each search result row (E05 open question 6).
- **Known gaps fixed before NFR3 is accepted:** S04.4 F1, S04.4 F2 and S05.3 B2. Also S05.1 F2, a missing test, because this epic touches the public page's tests.

## Rules

**What search shows (US1, R1)**

- Search shows only **published pages**, each as its **live version**: the name, photo, room and hazard level an anonymous visitor sees on the page itself.
- Everyone gets the same results for the same search, whoever they are: an anonymous visitor, a contributor (also the author of a pending update), and an admin. Only "Delete page" differs (below).
- Never in the results, by text or by any filter: a pending page, a rejected page, a deleted page, and any name, manufacturer, model, category, room, hazard type, protective equipment item, hazard level or photo that exists only in a pending or rejected update. While an update is pending or rejected, the page is found by its live values only, and its row shows the live photo and badge.
- After an update is approved, the page is found by its new values and no longer by values that only the old version had.
- A page with a pending deletion request is found as before, with no sign of the request.

**Searching (US1)**

- The search text matches anywhere in the name, the manufacturer or the model, ignoring upper and lower case. "rotary", "ROTARY" and "evaporator" all find "Rotary evaporator". Every character is matched as typed: `%` and `_` have no special meaning.
- Leading and trailing spaces are ignored. A search of only spaces is the same as no search: every published page is listed (open question 1).
- The search runs when the student presses Enter or "Search", not while typing (open question 5). A filter change also applies the text then in the search box, so the results always match what is on screen (design open question C).
- Results are in alphabetical order of name (open question 2). All results show on one page, with no paging (open question 6).
- Each result shows the name as a link to the safety page, the photo with the instrument's name as its alt text, the lab room, and the hazard level as a word with its icon.
- The number of results is shown above them ("1 safety page", "12 safety pages").
- When nothing matches: "No safety pages match your search." When no page is published at all: "No safety pages yet."
- While results are loading: "Searching…". If the search fails (offline, server error): "Couldn't load, try again." with "Retry"; the search text and filters are kept.
- Going back from a safety page returns to the same search text, filters and results (open question 7).

**Filtering (US2)**

- Five filters: category, lab room, hazard type, protective equipment and hazard level. Each offers exactly the §4.2 list, the seeded lab rooms, or Low / Medium / High.
- The filters sit behind a "Filters" button at every width. It is closed when the search page opens, unless a filter is already active, for example after going back (design open question D).
- Several values can be chosen in each filter. A filter with no value chosen doesn't narrow the results (open question 3).
- Within one filter, a page matches if it has **any** of the chosen values. Choosing Medium and High lists the medium and the high pages.
- A page matches a hazard type or protective equipment filter when at least one chosen item is on its live version. A page with "No significant hazards" matches no hazard type; a page with "No PPE beyond standard lab attire" matches no protective equipment item.
- Filters combine with each other and with the search text: a result matches **every** active filter and the text.
- The results update as soon as a filter value is chosen or removed.
- A filter is active when at least one of its values is chosen. The button shows how many filters are active, not how many values ("Filters (2)"). The search text doesn't count as a filter.
- "Clear all" removes every chosen value from all five filters in one click and keeps the search text (open question 4). It shows only while at least one filter is active.
- A filter value outside the lists (for example from a hand-written address), alone or next to valid values, is refused by the server with nothing returned, and the page shows "Couldn't load, try again."

**Deleting from search (US13)**

- An approved admin sees "Delete page" in each result row. It opens the same confirmation as on the public page, naming the page; "Cancel" changes nothing. Confirming deletes the page as in E05, shows a confirmation, and the row leaves the results.
- Anonymous visitors, pending and rejected accounts and approved contributors see no "Delete page" in any row, and the server refuses them as in E05.
- If the page was already deleted (for example by another admin), the admin is told the page was not found, and the row leaves the results.

**Speed (NFR1, M1, M2)**

- The timed test runs in `pnpm e2e` on at least 50 seeded published pages, each with a photo. It runs 20 searches and opens the top result each time; each search is chosen so that the correct page is the top result.
- M2 is the time from submitting the search until the results are shown. M1 is the time from submitting the search until the opened safety page and its photo are fully shown. At p95, M2 ≤ 1 s and M1 ≤ 3 s, at each width `pnpm e2e` runs.
- The seeded pages exist only on the test database, and both `pnpm e2e` and `pnpm qa:serve` have them, so the Lighthouse run and the browser tests have data (design open question B). The development database is not seeded by this epic.

**Accessibility (NFR3, M5)**

- Lighthouse accessibility on mobile scores at least 90 on the search page (with results and the filters shown) and on a safety page (with hazards, protective equipment and GHS pictograms), run against the `pnpm qa:serve` copy and recorded in `qa.md` (open question 8).
- Every filter and the search box have a visible label. Every action can be reached and used with the keyboard, and focus is always visible.
- The number of results is announced to a screen reader after each search and each filter change, without moving focus.
- Hazard levels and hazards are never shown by colour alone. Every image has alt text: the instrument's photo its name, and each GHS pictogram its name as its alt text (design open question E).
- **S04.4 F1:** a keyboard user who chooses a photo from "Change photo" keeps focus on "Change photo" while it uploads, and still has it when a refusal is announced.
- **S04.4 F2:** when a submit fails because the photo is missing, the message is announced once, not twice.
- **S05.3 B2:** Escape closes an open delete confirmation, like "Cancel", even after focus has moved out of it. The same holds for the request-deletion confirmation.

**Mobile (NFR2)**

- Every screen of the app has no sideways scrolling at 375 px.
- At 375 px, the search box and the first result are visible without scrolling while the filters are closed.

## Scope

- The search page as the home page (`/`), replacing today's placeholder home page: search box, results with name, photo, room and hazard badge, result count, "no results", loading and failure states.
- The five filters with several values each, behind a "Filters (n)" button at every width, and "Clear all".
- "Delete page" in each result row for admins, with the E05 confirmation.
- Automated tests, through the server and in the browser, of the R1 cases above: pending and rejected pages, a pending and a rejected update of a live page, an approved update, a page with a deletion request, and a deleted page (the E06 part of M3).
- A test seed of at least 50 published pages with photos, used by `pnpm e2e` and `pnpm qa:serve`, and the timed M1 and M2 test in `pnpm e2e`.
- A Lighthouse run (M5) on the search page and a safety page, and the accessibility fixes it needs.
- S04.4 F1, S04.4 F2, S05.3 B2 and S05.1 F2.
- A final 375 px check of every screen.

## Out of scope

- Typo-tolerant search, "did you mean", suggestions while typing, search by hazard or guideline text, and ranking by relevance (open question 2).
- Requiring a page to have all the chosen values of one filter (open question 3); showing how many pages each filter value would give.
- Paging or "load more" (open question 6).
- A separate admin list of all published pages: the search page with nothing typed lists them all, with "Delete page" in each row (open question 1, E05 open question 6).
- Chemical pages and searching by chemical (PRD §6).
- The assistant (E07). It must prove the same R1 cases against a pending update and a deleted page.
- Seeding the development database, and replacing the placeholder lab rooms (PRD §7 open question; before the demo).
- Other known gaps in the brief: S02.2 F4 and S03.1 F2 (open question 9), S05.2 F1, S05.3 F1 and B1, S05.4 F2, and the older minor ones. Also the acceptance criteria waiting on the user (S03.1 AC17, S03.3 F1).

## Acceptance criteria

- [x] **C1** An anonymous visitor opens `/` on a phone. They see a labelled search box, a "Filters" button (closed) that opens the five filters, and, with nothing typed, every published page in alphabetical order with the count ("N safety pages"). Each row shows the name as a link, the photo, the lab room and the hazard level as a word with its icon. No pending or rejected page is listed.
- [x] **C2** Searching "rotary", "ROTARY" or "evaporator" finds "Rotary evaporator", and so do its manufacturer and its model "R-300". A search of only spaces lists every published page. Searching "zzz" shows "No safety pages match your search." An automated test shows that searching `%` or `_` finds only pages whose name, manufacturer or model contains that character.
- [x] **C3** Choosing one category lists only pages in it; choosing a second category adds the pages in that one. Then choosing the hazard levels Medium and High keeps only those pages whose level is Medium or High, and search text narrows them further. "Filters (2)" is shown, however many values are chosen in the two filters. Results update as each value is chosen or removed. One click on "Clear all" removes every chosen value, keeps the search text, and shows the same results as the search text alone. Each filter offers exactly its §4.2 list, the seeded rooms, or Low / Medium / High.
- [x] **C4** Choosing one hazard type finds only pages with that hazard; choosing two finds pages with either, and never a page with neither. The same holds for protective equipment items. A page with "No significant hazards" is never found by a hazard type filter, and a page with "No PPE beyond standard lab attire" never by a protective equipment filter. An automated test calling the server with a filter value outside the lists, alone or next to valid values, is refused, with nothing returned.
- [x] **C5** The student opens a result, then goes back: the same search text, filters and results are shown. While a search loads, "Searching…" is shown. Offline, a search shows "Couldn't load, try again." with "Retry", keeping the search text and filters; back online, "Retry" shows the results.
- [x] **C6** The author of the live "Rotary evaporator" submits an update that changes its name, manufacturer, category, hazard level and photo. While the update is pending, and again after it is rejected, searching the new name or manufacturer finds nothing, filtering by the new category or hazard level doesn't list the page, and its row shows the live name, photo and badge. This is the same for an anonymous visitor, the author and an admin. Automated tests check it through the server and in the browser (M3).
- [x] **C7** Automated tests through the server show that a pending new page and a rejected new page are never found, by their name or by any filter (M3).
- [x] **C8** The update from C6 is approved. Searching the new name finds the page with the new photo and badge, and a name or manufacturer that only the old version had no longer finds it.
- [x] **C9** A page with a pending deletion request is found unchanged. After an admin deletes a page, it is not found by its name or any filter and is not in the list of all pages, for anyone. Automated tests check it through the server and in the browser (M3, US13).
- [x] **C10** An admin sees "Delete page" in each result row. It opens a confirmation naming the page, and "Cancel" changes nothing. Confirming shows a confirmation, and the row leaves the results. This works at 375 px too. An anonymous visitor, a pending account, a rejected account and an approved contributor see no "Delete page" in any row.
- [x] **C11** `pnpm e2e` seeds at least 50 published pages with photos and runs the timed test: 20 searches, each opening the correct top result. It prints the p95 of M2 (results shown) and M1 (page and photo fully shown) and fails if M2 is over 1 s or M1 over 3 s, at each width it runs.
- [x] **C12** Lighthouse accessibility on mobile, run against `pnpm qa:serve`, scores at least 90 on the search page with results and filters shown and on a safety page with hazards, protective equipment and GHS pictograms. Both scores are recorded in `qa.md` (M5).
- [x] **C13** With the keyboard alone, with visible focus throughout, a student searches, opens the filters, chooses two values in one filter and one in another, removes one value, clears them all and opens a result, and an admin deletes a page from a result row. A screen reader announces the number of results after each search and each filter change. Every photo has its instrument's name as alt text, and every GHS pictogram its name as alt text.
- [x] **C14** A keyboard user opens "Change photo" on the new-page form, the edit form and the fix form, and chooses a file that is refused. Focus stays on "Change photo" throughout, and the refusal is announced (S04.4 F1).
- [x] **C15** Submitting the new-page form without a photo announces the missing photo once, not twice (S04.4 F2).
- [x] **C16** With the delete confirmation open, an admin moves focus out of it and presses Escape. The confirmation closes as with "Cancel", and nothing is deleted. The same holds for the request-deletion confirmation (S05.3 B2).
- [x] **C17** A browser test shows that no one but the page's author sees "Suggest an update" on a published page: not an anonymous visitor, another contributor or an admin (S05.1 F2).
- [x] **C18** An automated test visits every screen of the app at 375 px, signed out, as a contributor and as an admin, and finds no sideways scrolling. At 375 px, with the filters closed, the search box and the first result are visible without scrolling. `pnpm e2e` runs the search, filter and delete-from-search journeys at both widths.
- [x] **C19** `pnpm verify` and `pnpm e2e` pass.

## Requirement changes

None. Every rule above is a reading of US1, US2, US13, R1, NFR1, NFR2 and NFR3 as they stand. The user decided open questions 1 to 9 on 2026-12-11. Several values per filter (open question 3) fits US2 as written: filters still combine with each other and with search, the number of active filters is shown, and one click clears all.

## Stories

<!-- architect: one row per story. /build-epic updates the status. -->

| ID  | Story | Delivers | Covers | Status |
| --- | ----- | -------- | ------ | ------ |
| S06.1 | [Search safety pages by name](S06.1-search-by-name/story.md) | C1, C2, C5, C6–C9 (text), C13 (count), C18 (search), C19 | US1, NFR2 | done |
| S06.2 | [Filter the results](S06.2-filters/story.md) | C1 (filters), C3, C4, C6, C7, C9 (filters), C13 (count), C18 (filters), C19 | US2, NFR2 | done |
| S06.3 | [Delete a page from the search results](S06.3-delete-from-search/story.md) | C9 (browser), C10, C13 (admin), C16, C18 (delete), C19 | US1, NFR3 | done |
| S06.4 | [Find the right page within 3 seconds](S06.4-search-speed/story.md) | C11, C19 | NFR1 | done |
| S06.5 | [Accessible and phone-friendly everywhere](S06.5-accessibility-mobile/story.md) | C12, C13, C14, C15, C17, C18, C19 | NFR3, NFR2 | done |

## Build report

<!-- /build-epic rewrites this section on every run. -->

Run of 2026-12-11…14. Nothing is committed.

### Stories

| Story | Tickets | Review rounds | Browser test | Known gaps |
| --- | --- | --- | --- | --- |
| S06.1 Search safety pages by name | 4 (2 BE, 2 FE) | 1 (APPROVE) | Run 1 PASS | none |
| S06.2 Filter the results | 4 (2 BE, 2 FE) | 1 (APPROVE) | Run 1 PASS | none |
| S06.3 Delete a page from the search results | 3 (3 FE) | 1 (APPROVE) | Run 1 PASS | none |
| S06.4 Find the right page within 3 seconds | 2 (1 BE, 1 FE) | 1 (APPROVE) | Run 1 PASS | none |
| S06.5 Accessible and phone-friendly everywhere | 3 (3 FE) | 1 (APPROVE) | Run 1 PASS | none |

### Epic criteria

| Criterion | Delivered | By |
| --- | --- | --- |
| C1 | yes | S06.1 (list, rows), S06.2 (Filters button and panel) |
| C2 | yes | S06.1 |
| C3, C4 | yes | S06.2 |
| C5 | yes | S06.1 |
| C6–C9 | yes | S06.1 (text / leaks), S06.2 (filters / leaks), S06.3 (deleted page in the browser) |
| C10 | yes | S06.3 |
| C11 | yes | S06.4 (seed + timed M1/M2) |
| C12 | yes | S06.5 (Lighthouse 100 / 100 in `qa.md`) |
| C13 | yes | S06.1 (count), S06.2 (count), S06.3 (admin delete), S06.5 (keyboard, alts) |
| C14, C15 | yes | S06.5 (S04.4 F1, F2) |
| C16 | yes | S06.3 (S05.3 B2) |
| C17 | yes | S06.5 (S05.1 F2) |
| C18 | yes | S06.1–S06.3 journeys at both widths; S06.5 every-screen 375 px |
| C19 | yes | final checks below |

### Findings and bugs

None opened in any story review or QA run. Earlier gaps closed in this epic: S04.4 F1, S04.4 F2, S05.3 B2, S05.1 F2. S02.2 F4 and S03.1 F2 stay as known gaps outside this epic (open question 9).

### Migrations

None. No index (E06-D2). Development database unchanged.

### Differences from the design

Recorded in each ticket's Implementation notes. The main ones:

- Search query starts from `instruments` and joins the published revision; the mapper takes a flat row (S06.1 BE-01).
- `q` is trimmed before the 200-character check; any array for `q` is refused (S06.1 BE-01).
- Test `FormData` setup copies jsdom form text fields so React Router 8 transitions don't break search tests (S06.1 FE-01).
- Smoke TC-7.1 / TC-8.1 wait for the search box after `/` replaced the home placeholder (S06.1 FE-02).
- Filter draft text uses `onDraftChange` + page state, not a ref (S06.2 FE-01). `useInstrumentSearch` takes raw string arrays so a bad address value reaches the server (AC6).
- Filter e2e clicks controlled checkboxes; Low hazard pages clear training-required for the shared schema (S06.2 FE-02).
- Escape on both confirmations uses a document `keydown` listener (S06.3 FE-02).
- Seed helpers export shared API helpers and optional pictogram / no-hazards / attire-only options; seed project timeout 180 s (S06.4 BE-01).
- Timed test covers AC3 and AC4 in one spec per width (S06.4 FE-01).
- Edit/fix AC5 photo refusal uses a server `fields: photoId` (those forms always load a photo); e2e AC4 uses an oversize file (S06.5 FE-01).
- Lighthouse needed no search/AppShell/`index.html` changes beyond pictogram alts (S06.5 FE-02).
- Keyboard helper shared with S06.3; no Tailwind layout fixes for 375 px (S06.5 FE-03).

### Where to look first

| Story | Files |
| --- | --- |
| S06.1 | `apps/api/src/modules/instruments/published-instruments.query.ts` (`search`), `apps/web/src/pages/search/SearchPage.tsx`, `e2e/tests/search.spec.ts` |
| S06.2 | same query `search`, `apps/web/src/pages/search/SearchFilters.tsx`, `e2e/tests/search-filters.spec.ts` |
| S06.3 | `apps/web/src/pages/search/SearchResultRow.tsx`, `apps/web/src/components/DeletePageConfirmation.tsx`, `e2e/tests/search-delete.spec.ts` |
| S06.4 | `e2e/helpers/search-seed.ts`, `e2e/tests/search-speed.spec.ts`, `e2e/qa-serve.ts` |
| S06.5 | `apps/web/src/components/safety-page-form/PhotoField.tsx`, `apps/web/src/components/safety-page-view/PictogramList.tsx`, `e2e/tests/accessibility.spec.ts`, `e2e/tests/every-screen-375.spec.ts` |

### Final checks (Step 3)

Repeated by `/complete-epic` on 2026-12-23: `pnpm verify` passed on its second run (shared 237, API unit 145, web 579, integration 596; the first run failed only because Vitest workers timed out starting on a busy machine); `pnpm e2e` **121 passed**; desktop **M2 p95 297 ms · M1 p95 611 ms**, mobile **M2 p95 158 ms · M1 p95 379 ms**; docs-check OK (183 docs). The build run's figures follow.

- `pnpm verify`: passed (format, lint, typecheck, unit, integration, build, docs-check).
- `pnpm e2e`: **121 passed**, 1 skipped (desktop skip of the mobile-only 375 px every-screen test). Timed search this run: desktop **M2 p95 356 ms · M1 p95 613 ms**; mobile **M2 p95 115 ms · M1 p95 324 ms** (limits 1 s / 3 s).
- `node .claude/tools/docs-check.mjs`: OK (183 docs, 8 epics).
- Lighthouse mobile accessibility (against `pnpm qa:serve`, recorded in S06.5 `qa.md`): search with Filters open **100**; safety page with hazards, PPE and pictograms **100**.

### How to try it

On `pnpm qa:serve` → [http://localhost:4100](http://localhost:4100) (seeds ≥ 50 published pages on the test database).

**Anonymous visitor**

1. Open `/`. See the labelled search box, closed "Filters", and published pages A–Z with the count.
2. Search "Analytical" or "Sartorius"; open a result; go Back — the same search and results return.
3. Open "Filters", tick two categories and one hazard level; confirm "Filters (2)" and the narrowed list; "Clear all".
4. At 375 px, confirm the box and first result are visible with Filters closed, and there is no sideways scroll.

**Approved contributor**

1. Log in as a contributor who owns a published page.
2. Search finds that page; the row has no "Delete page".
3. Open the public page: only the author sees "Suggest an update" (others do not).

**Approved admin**

1. Log in as an admin. On `/`, each result row shows "Delete page".
2. Open a confirmation, move focus to the header LabSafe link, press Escape — it closes like Cancel.
3. Confirm a delete; the status says the page was deleted and the row leaves the results.
4. Search for the deleted name — nothing matches.

## Verification

<!-- architect, /complete-epic: **GREEN** or **RED** · date, then the evidence. -->

**GREEN** · 2026-12-23

- **Stories:** S06.1 to S06.5 are each architect APPROVE in round 1 with no findings and verification GREEN ([S06.1](S06.1-search-by-name/review.md), [S06.2](S06.2-filters/review.md), [S06.3](S06.3-delete-from-search/review.md), [S06.4](S06.4-search-speed/review.md), [S06.5](S06.5-accessibility-mobile/review.md)), and browser test run 1 PASS. No blocker or major finding or bug is open; there were no feedback rounds (no `epic-review.md`).
- **Criteria:** every story criterion has a test titled with it (in `packages/shared/src`, `apps/api/test`, `apps/web/src` and `e2e/tests`), except S06.5 AC1, which is Lighthouse by hand (open question 8): mobile accessibility 100 on `/` with the filters open and 100 on a safety page with hazards, protective equipment and pictograms, in [S06.5 qa.md](S06.5-accessibility-mobile/qa.md) (M5, C12). C1 to C18 are delivered as the Build report's table maps them; C19 by the checks below.
- **Checks today:** `pnpm verify` passed on its second run: shared 237, API unit 145, web 579, integration 596 tests; docs-check OK (183 docs). The first run failed only because 13 web test files' Vitest workers timed out while starting ("Timeout waiting for worker to respond") on a loaded machine; no test failed. `pnpm e2e`: 121 passed. Timed search (C11, M1, M2, p95 of 20): desktop M2 297 ms · M1 611 ms; 375 px M2 158 ms · M1 379 ms, against 1000 ms and 3000 ms.
- **Code against design:** no migration, no new table, column or index (E06-D2); no new error code (400 `VALIDATION_FAILED` covers every refusal); no new dependency. `GET /api/instruments` is `@Public()`, parses the shared `InstrumentSearchQuery` with the Zod pipe and reads no caller; `PublishedInstrumentsQuery.search` starts from `instruments`, joins only through `published_revision_id` with status APPROVED, binds an escaped `ILIKE … ESCAPE '\'` pattern, uses `IN (…)` and `EXISTS … IN (…)` per filter, checks room ids first, selects the five result fields and orders by `lower(name)`, slug (E06-D1, E06-D5). `q` is one value; filters are repeated keys with the `simple` parser. The seed uses only the test copy's HTTP API and refuses any other address (E06-D4). Deleting from a row uses S05.3's unchanged admin-only route; the "Who may do what" table holds.
- **Documents brought up to date:** the [design doc](../../technical-design/design-doc.md) §2, §3 (no E06 migration, `search_vector` to E07, I1 names search, E06-D1), §4 (the endpoint's real parameters, repeated keys, response and 400s, E06-D5), §6.2, §7 and D9 (`ILIKE` with no `pg_trgm` index, E06-D2, as the user approved), §8 (no new code) and §9 (the e2e seed through the API in a `seed` project and `qa:serve`, E06-D4; the timed and 375 px tests; Lighthouse by hand). [design.md](design.md): the tickets' as-built differences and the hook's raw parameters. [S06.4](S06.4-search-speed/story.md) API contract: every route the seed calls. `apps/api/CLAUDE.md`: the E06-D2 index exception and the filters in the `instruments` module. `apps/web/CLAUDE.md`: the `/contribute/new` and `/instruments/:slug` rows (S06.5) and the search, filter, keyboard and timed-test e2e helpers.
- **Known gaps:** none from this epic; every story's "Known gaps" is empty. Left open by decision (open question 9 and "Out of scope"): S02.2 F4, S03.1 F2, S05.2 F1, S05.3 F1 and B1, S05.4 F2, and the acceptance criteria waiting on the user (S03.1 AC17, S03.3 F1). Closed here: S04.4 F1, S04.4 F2, S05.3 B2 (C14 to C16) and S05.1 F2 (C17).
- **Watch:** `pnpm verify` can fail on Vitest worker start-up time-outs when the machine is busy; rerun before reading it as a failure.
- **For later epics:** E07 must prove R1 and M3 for the assistant against a pending update of a live page and a deleted page, and can reuse `PublishedInstrumentsQuery` (E06-D1); `search_vector`, if kept, is E07's migration.

## Open questions

All decided by the user on 2026-12-11. None is open.

1. **What does the search page show before anything is typed?** *Decided by the user: "list all published pages A–Z before typing."* Every published page, in alphabetical order. Admins get a list of all published pages with "Delete page" in each row, which answers E05 open question 6 with no new screen.
2. **In what order are results shown?** *Decided: the chosen option kept.* Alphabetical by name.
3. **One value or several per filter?** *Decided by the user: "several values per filter, a page matches if it has any of them; filters still combine with each other and the text."* This replaces the first choice of one value per filter. A filter is active when at least one value is chosen, and "Filters (n)" counts active filters, not values. C3, C4 and C13 changed to match.
4. **What does "Clear all" clear?** *Decided: the chosen option kept.* Every value in the five filters; the search text stays.
5. **When does a search run?** *Decided by the user: "text search on Enter or Search, filters apply at once."* This matches "from submitting a search" in M1. A filter change also applies the text then in the box (design open question C, chosen option kept).
6. **Paging.** *Decided: the chosen option kept.* None; all results on one page, which suits the expected 20 to 100 instruments (PRD §7).
7. **Back from a page.** *Decided: the chosen option kept.* Going back returns to the same search text, filters and results.
8. **How is Lighthouse run?** *Decided: the chosen option kept.* By hand against `pnpm qa:serve`, which now has the 50 seeded pages (design open question B), with the scores recorded in `qa.md`. It is not part of `pnpm verify` or `pnpm e2e`.
9. **NFR3 with two older accessibility gaps left open.** *Decided by the user: "S02.2 F4 and S03.1 F2 stay as known gaps."* NFR3 is accepted without them; they stay in the brief.

## Changes

- 2026-12-09 · Product-manager `/design-epic E06`: goal, requirements, rules, scope, acceptance criteria C1–C19 and open questions written, replacing the planning-time exit criteria. Adds the E05 obligations (R1 and M3 against a pending update and a deleted page, US13 "Delete page" in each search result row) and the gaps S04.4 F1, S04.4 F2, S05.3 B2 and S05.1 F2.
- 2026-12-09 · Architect `/design-epic E06`: [design.md](design.md) written (E06-D1 to E06-D4, open questions A–F) and the story table filled with S06.1–S06.5 and their tickets. No migration.
- 2026-12-11 · Product-manager `/design-epic E06` revision, user's answers: "Answers: A no search index. B yes, qa:serve seeds the 50 test pages. PM Q1 list all published pages A–Z before typing. E pictograms get their name as alt text, as C13 says. PM Q3 several values per filter, a page matches if it has any of them; filters still combine with each other and the text. PM Q5 text search on Enter or Search, filters apply at once. D filters behind a Filters (n) button at every width. PM Q9 S02.2 F4 and S03.1 F2 stay as known gaps. All other open questions: keep the chosen option." Open questions 1–9 marked decided. Several values per filter: US2 row, filtering rules, scope, out of scope, C3, C4 and C13 rewritten; "Filters (n)" counts active filters. Filters behind a "Filters" button at every width (D): US2 and NFR2 rows, rules, C1 and C18. The 50 seeded pages also in `pnpm qa:serve` (B): speed rule and scope. Pictogram alt text is its name (E): accessibility rule and C13. A filter change applies the text in the box (design C): searching rule. No requirement change.
- 2026-12-11 · Architect `/design-epic E06` revision, same feedback: [design.md](design.md) adds E06-D5 (filters as repeated query parameters, any value within a filter and every filter together, native checkbox groups), `FILTER_VALUES_MAX` (50), the pictogram alt text and open questions A–F marked decided. S06.1 AC11 (`q` is one value, refused when given twice; only filters repeat). S06.2 AC1–AC8 rewritten for several values per filter, "Filters (n)" counting active filters, a bad value next to valid ones refused, and its four tickets. S06.5 AC2 (keyboard journey with several values), AC3 (pictogram names as alt text, read once) and AC7 (`/` with the filters open), and its FE-02 and FE-03. S06.3 and S06.4 unchanged. No migration.
- 2026-12-23 · Architect (`/complete-epic`): "Verification" written, GREEN. Deviations recorded in the project [design doc](../../technical-design/design-doc.md) (§7 and D9: no `pg_trgm` index, E06-D2; §4: the search endpoint, its parameters and repeated keys, E06-D5; §3 I1: search reads only the published revision, E06-D1; §9: the test seed through the API, E06-D4; §8: no new error code), in [design.md](design.md) (the tickets' as-built differences) and in S06.4's API contract. `apps/api/CLAUDE.md` and the page list and e2e helpers in `apps/web/CLAUDE.md` updated. No acceptance criterion changed.
- 2026-12-23 · Product-manager (`/complete-epic`): C1–C19 ticked against the stories' tests, qa.md run 1 of each story, the Lighthouse scores in S06.5 qa.md and today's checks. Acceptance-log entry E06 (GREEN) added to the [PRD](../../prd/PRD.md#8-acceptance-log). The photos' alt text is "Photo of <name>" (S06.5 AC3), read as meeting C13's "its instrument's name as alt text". No requirement change.
