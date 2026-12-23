---
id: FE-03
story: S06.3
layer: fe
status: done # todo | doing | done
depends_on: [FE-01, FE-02]
covers: [AC1, AC6, AC7]
updated: 2026-12-14
---

# FE-03 The delete-from-search journey

**Goal:** `pnpm e2e` proves at both widths that an admin deletes a page from its search row with the keyboard alone, and that the page is then gone from search for everyone. **Contract:** [story.md](../story.md#api-contract)

## Files

- create `e2e/tests/search-delete.spec.ts`
- change `e2e/helpers/search.ts` (a focus-visible check, if not there yet)

## Constraints

- The admin's steps use only `keyboard.press` and `keyboard.type` after the page opens; each focused control is checked for a visible focus indicator (a computed outline that is not `none`).
- The Escape step moves the focus out of the confirmation first (for example to the header link), then presses Escape; the page must still be found afterwards.
- After the delete, check as an anonymous visitor in a new context: by unique name, by its category with that name, and absent from the list of every page (search the unique part only; never assert the full list).
- No "Delete page" for an anonymous visitor and an approved contributor (`apiContributor`'s account, logged in).
- `hasNoHorizontalScroll` with the confirmation open; `browser.newContext()` gets the project's viewport.
- Tests titled `S06.3 AC<n>`.
- Schema change: no.

## Out of scope

The student's keyboard journey (S06.5).

## Implementation notes

**Files changed:**

- `e2e/tests/search-delete.spec.ts`
- `e2e/helpers/search.ts`
- `docs/epics/E06-search-filters/S06.3-delete-from-search/fe/FE-03-delete-journey.md`

**Differences from the ticket:**

- Also added `tabTo` in `e2e/helpers/search.ts` (Tab / Shift+Tab until a locator is focused, then `expectFocusVisible`), so the keyboard journey can reach the search box, "Delete page", the header LabSafe link and the confirm button without clicks.
- One combined e2e titled `S06.3 AC7 AC1 AC6` covers all three criteria (same pattern as S05.3 journeys).
- A second published page with the same token stays after the delete so anonymous and contributor AC1 checks still have a result row to assert has no "Delete page".
