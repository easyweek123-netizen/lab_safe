---
id: FE-01
story: S06.1
layer: fe
status: done # todo | doing | done
depends_on: [BE-01]
covers: [AC1, AC2, AC4, AC5, AC6, AC11, AC12]
updated: 2026-12-11
---

# FE-01 The search page

**Goal:** `/` becomes the search page: a labelled search box, the result count and rows, and every loading, empty and error state. **Contract:** [story.md](../story.md#api-contract)

## Files

- change `apps/web/src/api/instruments.ts` (`useInstrumentSearch`, key `['instrument-search', query]`)
- create `apps/web/src/pages/search/SearchPage.tsx`, `SearchForm.tsx`, `SearchResultRow.tsx`, `SearchPage.test.tsx`
- delete `apps/web/src/pages/home/HomePage.tsx`, `HomePage.test.tsx`
- change `apps/web/src/App.tsx` (index route)
- change `apps/web/src/test/msw.ts` (a default handler and a helper for `GET /api/instruments`)
- change `apps/web/CLAUDE.md` (page list row for `/`)

## Constraints

- The URL query is the state (E06-D3): the box shows the address's `q` and follows it when the address changes (Back, the header link), without an effect that copies it into state. Enter or "Search" writes the trimmed text with `replace`; only spaces removes `q`.
- `useInstrumentSearch`: `networkMode: 'always'`, no retry; validates with `InstrumentSearchResults` through `apiGet`; the search text is URL-encoded.
- One `role="status"` region always on the page holding "Searching…", the count or the empty text (AC4, AC12); the `alert` replaces it on failure; no focus move on results. Pattern for loading, error and Retry: `SafetyPagePage`; for a failed background refresh: E03-D7.
- Rows: name as an h2 `<Link>`, photo `loading="lazy"` with fixed width and height and alt "Photo of <name>", "Lab room: <name> (<code>)", `HazardLevelBadge`. Keys are slugs.
- Input `type="search"`, `maxLength` 200, a visible label; button at least 44 px tall; phone first (no sideways scroll at 375 px, the first row above the fold).
- Component tests titled `S06.1 AC<n>` with MSW: rows, order as received, alt, link (AC1); Enter and button send the trimmed text and update the address, typing sends nothing (AC2); the three texts (AC4); loading, failure, Retry, kept text, offline (AC5); Back and the header link (AC6); `maxLength` (AC11); the `status` content and focus after a search (AC12).
- Schema change: no.

## Out of scope

Filters (S06.2); "Delete page" in rows (S06.3); e2e (FE-02).

## Implementation notes

**Files changed:**

- apps/web/src/api/instruments.ts
- apps/web/src/pages/search/SearchPage.tsx
- apps/web/src/pages/search/SearchForm.tsx
- apps/web/src/pages/search/SearchResultRow.tsx
- apps/web/src/pages/search/SearchPage.test.tsx
- apps/web/src/pages/home/HomePage.tsx (deleted)
- apps/web/src/pages/home/HomePage.test.tsx (deleted)
- apps/web/src/App.tsx
- apps/web/src/test/msw.ts
- apps/web/src/test/setup.ts
- apps/web/CLAUDE.md

**Differences from the ticket:**

- `src/test/setup.ts` changed (not in the ticket's list). React Router 8 updates its state in `startTransition`, so a submit handler that navigates at once makes React call `new FormData(form, submitter)`, which the Node `FormData` swapped in by the setup can't read from a jsdom form (an uncaught error in every test that searched). The swapped class now copies a form's text fields from jsdom's `FormData`. Browsers are not affected.
- The box follows the address by "adjusting state during render" in `SearchForm` (the typed text is local `useState`, reset when the address's `q` changes), not an effect and not a `key` remount, because a remount on each search would move the focus off the box (AC12).
- `InstrumentSearchQuery`'s inferred type has a required `q` key, so the page passes `{ q: undefined }` for no text; the query key hashes it the same as `{}`.
- A `q` longer than 200 characters typed into the address (the box can't hold it) is sent as is; the server's 400 shows the `alert`.
- The E01 home tests (TC-4.1, TC-5.1, TC-6.1 to TC-6.3, TC-7.2) were deleted with `HomePage.test.tsx`, as the ticket says. TC-7.2 (not-found page leads home) is now `S06.1 AC6 the not-found page leads home to the search page`. The other `/` tests (`App.test.tsx`, `AccountMenu.test.tsx`, `RequireAccount.test.tsx`, `MySubmissions.test.tsx`) pass against the new default `GET /api/instruments` handler.
- `e2e/tests/smoke.spec.ts` TC-6.1 still expects the old lists on `/`, so it fails under `pnpm e2e` until FE-02 changes it (that file is in FE-02). `pnpm e2e` was not run here.
