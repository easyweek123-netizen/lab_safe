---
id: S06.1
epic: E06
title: Search safety pages by name
type: feature
status: done # draft | building | in-review | qa | done
covers: [US1, NFR2]
points: 5
updated: 2026-12-13
---

# S06.1 Search safety pages by name

| **Status** | see `status:` above |
| --- | --- |
| **Story points** | see `points:` above |
| **Epic criteria** | C1, C2, C5, C6 (text and rows), C7 (text), C8, C9 (text, list of all), C13 (announced count), C18 (search journey, 375 px first screen), C19 |
| **Design** | [design.md](../design.md) |
| **UX/UI designs** | none |
| **Dependencies** | none |

## User story

As a student standing at an instrument, I want to type its name, manufacturer or model and get its safety page, so that I can read the safety instructions within seconds without logging in.

## Acceptance criteria

- **AC1** Given three published pages, a pending new page and a rejected new page, When an anonymous visitor opens `/` on a 375 px phone, Then they see h1 "LabSafe", the search box labelled "Search by name, manufacturer or model" with the button "Search", the `status` "3 safety pages", and the three published pages in alphabetical order, each row with its name as a link to `/instruments/<slug>`, its photo, "Lab room: <name> (<code>)" and "Hazard level: <word>" with its icon; neither the pending nor the rejected page is listed.
  - Order ignores case ("autoclave" before "Balance"); same name: by slug.
  - The photo's alt is "Photo of <name>"; it loads lazily in a fixed box.
  - At 375 px the search box and the first row are visible without scrolling; nothing scrolls sideways.
  - `GET /api/instruments` answers `InstrumentSearchResults` with only `slug`, `name`, `photoId`, `labRoom`, `hazardLevel` per item.
- **AC2** Given the published "Rotary evaporator" (manufacturer "Büchi", model "R-300") among others, When the visitor types "rotary", "ROTARY", "evaporator", "büchi" or "r-300" and presses Enter or "Search", Then "Rotary evaporator" is listed, with the count of what matched.
  - The address becomes `/?q=<text>`; leading and trailing spaces are dropped before sending.
  - A search of only spaces lists every published page, the same as no text (no `q` sent).
  - Typing alone sends nothing.
- **AC3** Given pages named "Oven 100%", "Heat_block" and "Hot plate", When `GET /api/instruments?q=%` and `?q=_` are called, Then each returns only the page whose name, manufacturer or model contains that character; `?q=\` matches only a literal backslash.
- **AC4** Given the search page, When nothing matches ("zzz"), Then the `status` reads "No safety pages match your search."; When no page is published at all and nothing is typed, Then "No safety pages yet."; When one page matches, Then "1 safety page".
- **AC5** Given a search is sent, When it is loading, Then the `status` reads "Searching…"; When it fails (offline, 500, an answer outside the contract), Then the `alert` "Couldn't load, try again." with "Retry" shows instead of the results, and the box keeps its text; When "Retry" then succeeds, Then the results show.
  - Offline fails at once (no waiting for the network); no automatic retry.
  - Once results are shown, a failed background refresh keeps them (E03-D7).
- **AC6** Given a search for "evaporator", When the student opens a result and then goes back, Then `/` shows "evaporator" in the box and the same results, without "Searching…" when they are cached.
  - The header link "LabSafe" leads to `/` with an empty box and every published page.
- **AC7** Given the published "Rotary evaporator" and its author's pending update that changes the name to "Vacuum concentrator", the manufacturer to "Heidolph", the hazard level and the photo, When an anonymous visitor, the author and an admin search "vacuum concentrator" or "heidolph", Then nothing is found; When they search "rotary", Then the row shows the live name, the live photo id and the live hazard level; the same holds after the update is rejected.
  - The bodies are identical for the three callers (and for a pending and a rejected account).
- **AC8** Given a pending new page "Freeze dryer" and a rejected new page "Glove box", When anyone searches their names or lists every page, Then neither is in the results.
- **AC9** Given the update of AC7 is approved, When anyone searches "vacuum concentrator", Then the page is found with the new photo id and hazard level; When they search "rotary" or "büchi" (only the old version had them), Then it is not found.
- **AC10** Given a published page with a pending deletion request, When anyone searches it, Then its row is exactly as before the request; Given an admin deleted a published page, When anyone searches its name or lists every page, Then it is not there.
- **AC11** Given the search endpoint, When it is called with a text over 200 characters or with `q` given twice (`?q=oven&q=balance`), Then it answers 400 `VALIDATION_FAILED` (`fields: q`) with no items; the search box accepts at most 200 characters.
  - The text is always one value. Only the filters may be repeated (S06.2 AC4, E06-D5).
- **AC12** Given each search, When the results arrive, Then the count (or the empty text) is announced through the one `status` region and the focus stays on the search box or the button.
- **AC13** Given a 375 px and a 1280 px wide window, When `pnpm e2e` runs, Then the search journey passes at both widths: a unique published page is found by a word of its name, its manufacturer and its model; a pending update's new name finds nothing and the row shows the live name and a loaded photo (anonymous visitor and author); a deleted page is not found; Back restores the search; offline shows the `alert`, and "Retry" back online shows the results; nothing scrolls sideways.

## Out of scope

- Filters, "Filters (n)" and "Clear all" (S06.2); "Delete page" in rows (S06.3); the seed and the timed test (S06.4); Lighthouse and the other accessibility fixes (S06.5).
- Typo tolerance, suggestions, relevance order, paging (epic "Out of scope").

## API contract

Shared, in `packages/shared/src/schemas/instruments.ts`:

- `SEARCH_TEXT_MAX = 200`.
- `InstrumentSearchQuery { q?: string }`: one value, trimmed; empty after trimming becomes absent; at most `SEARCH_TEXT_MAX`; `q` given twice arrives as an array and is refused. Other parameters are ignored here (S06.2 adds the filters, which may repeat).
- `InstrumentSearchResult { slug: string, name: string, photoId: uuid, labRoom: LabRoom, hazardLevel: HazardLevel }`.
- `InstrumentSearchResults { items: InstrumentSearchResult[] }`.

| Method | Path | Who may call | Request → Response | Errors |
| ------ | ---- | ------------ | ------------------ | ------ |
| GET | /api/instruments | Public (same answer for everyone) | query `InstrumentSearchQuery` → 200 `InstrumentSearchResults`, alphabetical | 400 `VALIDATION_FAILED` (`fields: q`) |

## UI states

| Route | Loading | Empty | Error | Success |
| ----- | ------- | ----- | ----- | ------- |
| `/` | `status` "Searching…" | "No safety pages match your search." / "No safety pages yet." (in the `status`) | `alert` "Couldn't load, try again." + "Retry"; the box keeps its text | `status` "N safety pages" / "1 safety page", the rows |

## Approach

- **API:** `PublishedInstrumentsQuery.search` (E06-D1) with `like-pattern.ts`; `InstrumentsController` `@Get()`; mapper `instrument-search-result.response.ts`. Tests use `publishPage` and `createSignedInUser` from `test/page-helpers.ts` and `test/auth-helpers.ts`, and the update and reject routes as `pending-update.int.test.ts` does.
- **Web:** `src/pages/search/` replaces `src/pages/home/` at the index route; `useInstrumentSearch` in `src/api/instruments.ts`; the URL query is the state (E06-D3); row badge from `HazardLevelBadge`; states as `SafetyPagePage`.
- **e2e:** `e2e/tests/search.spec.ts`, with `apiContributor` and `approveThroughApi` from `e2e/helpers/review.ts`; `smoke.spec.ts` TC-6.1 follows the new home page.

## Tickets

1. [BE-01 Search endpoint](be/BE-01-search-endpoint.md)
2. [BE-02 Search never leaks unapproved or deleted content](be/BE-02-search-leak-tests.md)
3. [FE-01 The search page](fe/FE-01-search-page.md)
4. [FE-02 The search journey in the browser](fe/FE-02-search-journey.md)

## Known gaps

## Verification

**GREEN** · 2026-12-13 · architect review round 1 APPROVE ([review.md](review.md)), no findings. `pnpm verify` exit 0 (reported by the main session: format, lint, typecheck, unit, integration, build, docs-check OK). Every AC1–AC13 has a passing test titled `S06.1 AC<n>`: shared and `like-pattern` (AC2, AC3, AC11); `search.int.test.ts` (AC1–AC4, AC11); `search-leaks.int.test.ts` (AC7–AC10); `SearchPage.test.tsx` (AC1, AC2, AC4–AC6, AC11, AC12); `e2e/tests/search.spec.ts` (AC1, AC6, AC7, AC10, AC13). `pnpm e2e` was not part of this handoff.

## Changes

- 2026-12-11 · `/design-epic` revision (several values per filter, E06-D5): AC11 and the contract say that `q` is one value and is refused when given twice, while S06.2's filters may repeat. No other criterion changed.
