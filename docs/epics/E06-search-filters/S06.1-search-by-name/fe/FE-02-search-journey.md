---
id: FE-02
story: S06.1
layer: fe
status: done # todo | doing | done
depends_on: [BE-01, BE-02, FE-01]
covers: [AC1, AC6, AC7, AC10, AC13]
updated: 2026-12-11
---

# FE-02 The search journey in the browser

**Goal:** `pnpm e2e` proves the search journey and its R1 cases in a real browser at 1280 px and 375 px. **Contract:** [story.md](../story.md#api-contract)

## Files

- create `e2e/tests/search.spec.ts`
- create `e2e/helpers/search.ts` (open `/`, search, the result row by name)
- change `e2e/helpers/review.ts` (`ApiPageOptions` gains manufacturer and model)
- change `apps/web/CLAUDE.md` ("Tests": the search helpers)
- change `e2e/tests/smoke.spec.ts` (TC-6.1 checks the new home page: header link, h1 "LabSafe", the labelled search box; TC-7.1 and TC-8.1 unchanged)

## Constraints

- Every page made here has a unique name (`uniquePageName`) and is searched by its unique part, because other specs share the database and publish "Rotary evaporator <unique>" pages; never assert the full list.
- Set up pages with `apiContributor`, `approveThroughApi` and `suggestUpdate`; delete as the setup admin through the API.
- Photo checks use `expectPhotoLoaded`.
- At 375 px assert the search box and the first row are in the viewport before scrolling, and `hasNoHorizontalScroll` on `/` with results (AC1, AC13).
- Offline with `context.setOffline(true)`; Back with `page.goBack()` (AC6, AC13).
- AC7 in the browser as an anonymous visitor and as the author; AC10 the deleted page.
- Tests titled `S06.1 AC<n>`.
- Schema change: no.

## Out of scope

Filter and delete journeys (S06.2, S06.3); the timed test (S06.4).

## Implementation notes

**Files changed:**

- e2e/tests/search.spec.ts
- e2e/helpers/search.ts
- e2e/helpers/review.ts
- e2e/tests/smoke.spec.ts
- apps/web/CLAUDE.md
- apps/web/src/pages/search/SearchForm.tsx

**Differences from the ticket:**

- TC-7.1 and TC-8.1 had to change after all: they still waited for the old lab-rooms / hazard-types lists on `/`. They now wait for the search box (and TC-8.1 checks it after "Go to the home page"); their titles and purpose are the same.
- Pages share a `uniqueSearchToken` in their names (not only `uniquePageName`), so a search for that token can assert an exact count without listing every published page in the shared database.
- `e2e/helpers/search.ts` also has `rejectThroughApi` and `deletePublishedPage` (setup admin through the API) for AC1's rejected page and AC10's delete; the ticket only named open / search / row helpers.
- After a delete, AC10 reloads before searching again so E03-D7 does not keep the cached hit for the same `q`.
- AC13's offline search uses the full page name (not yet in the query cache); a repeat of `token` / manufacturer / model would keep showing cached rows instead of the alert.
- `searchFor` clears the box and uses `pressSequentially` then Enter, because a fast Playwright `fill` raced React's controlled `typed` state and submitted the previous query.
- `SearchForm` submit reads `q` from `FormData` (the field's DOM value) so the same race cannot submit a stale `typed` value; not listed in the ticket's files.
