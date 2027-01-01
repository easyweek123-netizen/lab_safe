---
id: FE-01
story: S06.2
layer: fe
status: done # todo | doing | done
depends_on: [BE-01]
covers: [AC1, AC2, AC3, AC6, AC7]
updated: 2026-12-14
---

# FE-01 The filter panel

**Goal:** the search page gets the "Filters (n)" disclosure with five labelled checkbox groups and "Clear all", each tick applied at once and kept in the address. **Contract:** [story.md](../story.md#api-contract)

## Files

- create `apps/web/src/pages/search/SearchFilters.tsx`, `FilterGroup.tsx`, `SearchFilters.test.tsx`
- create `apps/web/src/pages/search/search-query.ts`, `search-query.test.ts` (read the address into a query, write a query back, count active filters)
- change `apps/web/src/pages/search/SearchPage.tsx`, `SearchForm.tsx`, `SearchPage.test.tsx`
- change `apps/web/src/api/instruments.ts` (`useInstrumentSearch` sends each value as a repeated key)
- change `apps/web/src/test/msw.ts` (the search handler reads the filters with `getAll`)
- change `apps/web/CLAUDE.md` (the `/` row)

## Constraints

- The address is the state (E06-D3, E06-D5): each ticked value is one repeated key (`append`), read back with `getAll`, so a ticked box is computed from the address during render, never copied into state; ticking, unticking and "Clear all" write with `replace`; a change also applies the box's text (open question C). The values in the address go to `useInstrumentSearch` unchanged, so a hand-written bad value reaches the server and is refused (AC6).
- The disclosure is a `button` with `aria-expanded` and `aria-controls`, the same at every width, open on load only when the address holds a filter (open question D). Its text is "Filters", or "Filters (n)" where n counts filters with at least one value, not values.
- Groups: each is the shared `ChoiceGroup` (legend = the filter's name, `columns`) of shared `Checkbox`es, the constants in list order; no "Any"; rooms from `useMetaLists` as "<name> (<code>)" (pattern `IdentitySection`), with the room group's own loading and failure states (AC1). Do not change `ChoiceGroup` or `Checkbox`.
- "Clear all" is the panel's first control, only while a filter is active; afterwards the focus goes to "Filters" (AC3).
- The S06.1 `status` region announces the new count; the focus stays on the checkbox (AC7).
- A 400 for a hand-written value shows the S06.1 failure `alert` (AC6).
- Checkbox rows at least 44 px tall (as `Checkbox` is), no sideways scroll at 375 px with the panel open.
- Unit tests of `search-query.ts` and component tests titled `S06.2 AC<n>` with MSW: closed on load and open with a filter in the address, exact options (AC1); two values in one filter, a second filter, untick, "Filters (2)", the repeated keys in the address and the request, Back, offline (AC2); "Clear all" and focus (AC3); a bad value in the address (AC6); announcement and focus (AC7).
- Schema change: no.

## Out of scope

The e2e journey (FE-02).

## Implementation notes

**Files changed:**

- `apps/web/src/pages/search/search-query.ts`
- `apps/web/src/pages/search/search-query.test.ts`
- `apps/web/src/pages/search/FilterGroup.tsx`
- `apps/web/src/pages/search/SearchFilters.tsx`
- `apps/web/src/pages/search/SearchFilters.test.tsx`
- `apps/web/src/pages/search/SearchPage.tsx`
- `apps/web/src/pages/search/SearchForm.tsx`
- `apps/web/src/api/instruments.ts`
- `apps/web/src/test/msw.ts`
- `apps/web/CLAUDE.md`
- `docs/epics/E06-search-filters/S06.2-filters/fe/FE-01-filter-panel.md`

**Differences from the ticket:**

- `SearchPage.test.tsx` was not changed: existing S06.1 cases still pass; all new S06.2 coverage lives in `SearchFilters.test.tsx` and `search-query.test.ts`.
- Draft text for open question C uses `onDraftChange` + page state (not a ref), because updating a ref during render fails `react-hooks/refs`.
- `useInstrumentSearch` takes `InstrumentSearchParams` (raw string arrays) instead of the shared Zod `InstrumentSearchQuery` output type, so bad address values are sent unchanged (AC6).
- `instrumentSearchHandler` also accepts a function of the parsed query (`getAll` per filter), so tests can assert repeated keys without a second helper.
