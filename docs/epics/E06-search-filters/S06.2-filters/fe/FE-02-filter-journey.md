---
id: FE-02
story: S06.2
layer: fe
status: done # todo | doing | done
depends_on: [BE-01, BE-02, FE-01]
covers: [AC2, AC5, AC8]
updated: 2026-12-14
---

# FE-02 The filter journey in the browser

**Goal:** `pnpm e2e` proves the filter journey and the pending-update filter case at 1280 px and 375 px. **Contract:** [story.md](../story.md#api-contract)

## Files

- create `e2e/tests/search-filters.spec.ts`
- change `e2e/helpers/review.ts` (`ApiPageOptions` gains category, lab room and hazard level) and `e2e/helpers/search.ts` (open "Filters", tick or untick a value by its group and label)

## Constraints

- Pages get unique names, and the journey always combines filters with the unique search text, so other specs' pages never change the expected results. Make at least three pages so that the second category adds results and the hazard level removes some.
- Check "Filters" closed on load (`aria-expanded` false) and, at 375 px, the box and first result in the viewport before opening it; check "Filters (2)" with two values in one filter and one in another, then "Filters (1)" after unticking.
- The pending update in AC5 changes the category; as an anonymous visitor, the new category with the page's unique text lists nothing, the live category lists the live row.
- Back with `page.goBack()`; viewport and scroll checks as in `search.spec.ts`.
- Tests titled `S06.2 AC<n>`.
- Schema change: no.

## Out of scope

The keyboard-only journey (S06.5).

## Implementation notes

**Files changed:**

- `e2e/tests/search-filters.spec.ts`
- `e2e/helpers/review.ts`
- `e2e/helpers/search.ts`
- `docs/epics/E06-search-filters/S06.2-filters/fe/FE-02-filter-journey.md`

**Differences from the ticket:**

- `ApiPageOptions.hazardLevel` of `LOW` sets `trainingRequired` false (and clears `trainingGivenBy`) so the shared schema accepts the page; Medium and High keep the previous training-required defaults.
- `setFilterCheckbox` clicks the box instead of Playwright's `check()` / `uncheck()`, because the filters are React-controlled from the address and `check()` fails before the URL rewrite re-renders.
- Three titled specs (`AC2`, `AC5`, `AC8`) instead of one combined journey: AC2 covers OR-within / AND-across, `Filters (n)`, repeated URL keys and Clear all; AC5 the pending-update category leak; AC8 the closed-on-load / 375 px viewport / Back / Clear all / sideways-scroll journey (and re-checks the pending-update category).
