---
id: S06.2
epic: E06
title: Filter the results
type: feature
status: done # draft | building | in-review | qa | done
covers: [US2, NFR2]
points: 5
updated: 2026-12-14
---

# S06.2 Filter the results

| **Status** | see `status:` above |
| --- | --- |
| **Story points** | see `points:` above |
| **Epic criteria** | C1 (the closed "Filters" button and the five filters), C3, C4, C6 (filters), C7 (filters), C9 (filters), C13 (announced count after a filter change), C18 (filter journey, 375 px with the filters closed), C19 |
| **Design** | [design.md](../design.md) (E06-D3, E06-D5) |
| **UX/UI designs** | none |
| **Dependencies** | S06.1 (the search endpoint and page) |

## User story

As a student, I want to narrow the list by category, lab room, hazard type, protective equipment and hazard level, choosing several values in each, so that I find the right instrument even when I don't know its name.

## Acceptance criteria

- **AC1** Given `/` with no filter in the address, When a visitor opens it, Then the button "Filters" shows closed (`aria-expanded` false) at every width; When they press it, Then the panel opens with five groups of checkboxes, each a group named by its legend "Category", "Lab room", "Hazard type", "Protective equipment" and "Hazard level", offering exactly its list in PRD order and nothing else: the §4.2 categories, the seeded lab rooms as "<name> (<code>)", the §4.2 hazard types, the §4.2 protective equipment and Low / Medium / High; no box is ticked.
  - The panel opens on load only when the address holds an active filter (for example after going back); pressing "Filters" again closes it.
  - While the lab rooms load: `status` "Loading filters…" in the panel; if they fail: `alert` "Couldn't load the filters, try again." with "Retry" in the panel; the search and the other four groups keep working.
- **AC2** Given the list of every published page, When the visitor ticks a category, Then the results update at once (no "Search" press) to the pages of that category; When they tick a second category, Then the pages of either category are listed; When they then tick the hazard levels Medium and High, Then only pages in one of the two categories **and** at level Medium or High remain; with text in the box, only those matching the text too; When they untick a value, Then the results update at once.
  - The button reads "Filters (2)" with two categories and two levels ticked: it counts active filters, not values; the search text doesn't count; "Filters" when no box is ticked.
  - The address holds each ticked value as a repeated parameter (`?category=HEATING_THERMAL&category=PRESSURE_VACUUM&hazardLevel=MEDIUM&hazardLevel=HIGH`), written with `replace`; a filter change also applies the text in the box.
  - Back from an opened result restores the ticked boxes, the text and the results, with the panel open.
  - When a filtered search fails (offline), the S06.1 `alert` and "Retry" show and every ticked box stays ticked; "Retry" back online shows the filtered results.
- **AC3** Given two active filters with three ticked values and the text "evaporator", When the visitor presses "Clear all", Then no box is ticked, the button reads "Filters", the box still holds "evaporator", the results equal those of the text alone, and the focus is on "Filters".
  - "Clear all" is the first control in the panel and shows only while at least one filter is active.
- **AC4** Given pages with "Laser", with "UV radiation", with both and with neither, and pages with and without "Face shield" and "Respirator", plus a page with "No significant hazards" and one with "No PPE beyond standard lab attire", When `hazard=LASER` is applied, Then only pages whose live version lists "Laser" are returned; When `hazard=LASER&hazard=UV_RADIATION`, Then pages with either are returned, the page with both once, and never a page with neither; the same holds for `protectiveEquipment=FACE_SHIELD&protectiveEquipment=RESPIRATOR`; the "No significant hazards" page is returned by no hazard type and the attire-only page by no protective equipment item.
  - Each of the five filters with one value and with two values, and all five together, return exactly the matching pages: any value within a filter, every filter and the text together; `category`, `labRoomId` and `hazardLevel` match the live version's values.
  - A value given twice (`hazardLevel=HIGH&hazardLevel=HIGH`) counts once.
- **AC5** Given the cases of S06.1 AC7 to AC10, When each filter is used instead of text, Then nothing leaks: a pending or rejected new page is found by no filter value it has; while an update of a live page is pending, and after it is rejected, the page is not listed under the update's new category, room, hazard level, hazard type or protective equipment item, and is listed under its live values with the live row, also when the new and the live value are ticked together (listed once, live row); after approval it is found by its new values and not by values only the old version had; a page with a pending deletion request is found unchanged; a deleted page is found by no filter.
  - Identical bodies for an anonymous visitor, a pending account, a rejected account, the author and an admin.
- **AC6** Given a filter value outside its list, alone or next to valid values (`category=LAB`, `category=HEATING_THERMAL&category=LAB`, `hazard=laser`, `hazardLevel=EXTREME`, `protectiveEquipment=GLOVES`, `labRoomId=not-a-uuid`, an unknown room id alone or next to a known one, an empty value `category=`, or more than 50 values in one filter), When `GET /api/instruments` is called, Then it answers 400 `VALIDATION_FAILED` naming the parameter, with no items; When such an address is opened in the browser, Then the page shows "Couldn't load, try again." with "Retry", and "Clear all" brings back results.
- **AC7** Given a box is ticked or unticked, When the new results arrive, Then the `status` announces the count (passing through "Searching…") and the focus stays on that checkbox.
- **AC8** Given a 375 px and a 1280 px wide window, When `pnpm e2e` runs, Then the filter journey passes at both widths: "Filters" is closed on load and, at 375 px, the box and the first result are visible without scrolling; open "Filters", tick a category (fewer results), tick a second category (more again), tick a hazard level ("Filters (2)"), untick it ("Filters (1)"), combine with a unique search text, open a result and go back (same ticked boxes and results), "Clear all" (text kept, same results as the text alone); a pending update's new category doesn't list its page; nothing scrolls sideways with the panel open.

## Out of scope

- Requiring a page to have every ticked value of one filter; counts per filter value (epic "Out of scope").
- "Delete page" in rows (S06.3); the keyboard-only journey (S06.5).

## API contract

Shared, in `packages/shared/src/schemas/instruments.ts`:

- `FILTER_VALUES_MAX = 50`.
- `InstrumentSearchQuery` gains five optional filters, each one value or a repeated parameter, parsed into a list of at least one and at most `FILTER_VALUES_MAX` values with duplicates removed; one value outside the list, or an empty value, refuses the query:
  - `category: Category[]`, `labRoomId: uuid[]`, `hazard: HazardType[]`, `protectiveEquipment: ProtectiveEquipmentItem[]`, `hazardLevel: HazardLevel[]` (the enums of `lists.ts`).
- `q` stays one value (S06.1 AC11).
- Wire format: repeated keys, `?hazard=LASER&hazard=UV_RADIATION` (E06-D5); no `[]` or comma syntax.

| Method | Path | Who may call | Request → Response | Errors |
| ------ | ---- | ------------ | ------------------ | ------ |
| GET | /api/instruments | Public (same answer for everyone) | query `InstrumentSearchQuery` with filters → 200 `InstrumentSearchResults`, each page once | 400 `VALIDATION_FAILED` (`fields` names the parameter; an unknown room: `labRoomId`) |

## UI states

| Route | Loading | Empty | Error | Success |
| ----- | ------- | ----- | ----- | ------- |
| `/` filter panel | `status` "Loading filters…" (lab rooms); results: "Searching…" | "No safety pages match your search." | rooms: `alert` "Couldn't load the filters, try again." + "Retry"; results: "Couldn't load, try again." + "Retry", ticked boxes kept | "Filters" (closed) or "Filters (n)", five checkbox groups, "Clear all" while a filter is active, updated count |

## Approach

- **API:** extend `InstrumentSearchQuery` and `PublishedInstrumentsQuery.search` (design "Data models": `IN (…)` for the columns, `EXISTS … IN (…)` on the child tables, one lookup of all given room ids first). `LabRoom` joins `InstrumentsModule`'s `forFeature`.
- **Web:** `SearchFilters.tsx` (the disclosure, "Clear all", the five groups) and `FilterGroup.tsx` (one `ChoiceGroup` of `Checkbox`es, the shared inputs) in `src/pages/search/`; `search-query.ts` reads and writes the address with `getAll` and `append`; fixed lists from `@labsafe/shared` constants, rooms from `useMetaLists` (as `IdentitySection`).
- **e2e:** `e2e/tests/search-filters.spec.ts`; `apiContributor`'s options gain category, room, level.

## Tickets

1. [BE-01 Filters on the search endpoint](be/BE-01-search-filters-endpoint.md)
2. [BE-02 Filters never leak unapproved or deleted content](be/BE-02-filter-leak-tests.md)
3. [FE-01 The filter panel](fe/FE-01-filter-panel.md)
4. [FE-02 The filter journey in the browser](fe/FE-02-filter-journey.md)

## Known gaps

## Verification

**GREEN** · 2026-12-14 · architect review round 1 APPROVE ([review.md](review.md)), no findings. `pnpm verify` exit 0 (reported by the main session: format, lint, typecheck, unit, integration, build, docs-check OK). Every AC1–AC8 has a passing test titled `S06.2 AC<n>`: shared schemas (AC4, AC6); `search-filters.int.test.ts` (AC4, AC6); `search-leaks.int.test.ts` (AC5); `search-query.test.ts` and `SearchFilters.test.tsx` (AC1–AC3, AC6, AC7); `e2e/tests/search-filters.spec.ts` (AC2, AC5, AC8). `pnpm e2e` was not part of this handoff.

## Changes

- 2026-12-11 · `/design-epic` revision after the user's answers (several values per filter, E06-D5; filters behind the button at every width). AC1: checkbox groups instead of selects, no "Any", "Filters" closed on load. AC2: two values in one filter list pages with either; "Filters (n)" counts active filters; repeated parameters in the address; unticking. AC3: three values cleared, focus on "Filters". AC4: two values per filter, a page with both listed once, a value given twice counts once. AC5: new and live value ticked together. AC6: a bad value next to valid ones, an empty value and the 50-value cap are refused; "a filter given twice" is no longer refused. AC7: the checkbox keeps focus. AC8: the journey ticks and unticks several values and starts with the panel closed. Contract and UI states follow.
