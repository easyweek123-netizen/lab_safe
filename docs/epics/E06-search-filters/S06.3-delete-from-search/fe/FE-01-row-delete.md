---
id: FE-01
story: S06.3
layer: fe
status: done # todo | doing | done
depends_on: []
covers: [AC1, AC2, AC3, AC4, AC5]
updated: 2026-12-14
---

# FE-01 "Delete page" in each result row

**Goal:** an approved admin deletes a page from its search row with the E05 confirmation, and the row leaves the results. **Contract:** [story.md](../story.md#api-contract)

## Files

- change `apps/web/src/pages/search/SearchResultRow.tsx`, `SearchPage.tsx`, `SearchPage.test.tsx`
- change `apps/web/src/components/DeletePageConfirmation.tsx`, `DeletePageConfirmation.test.tsx` (optional `onNotFound`)
- change `apps/web/src/api/instruments.ts` (`useDeleteInstrument` invalidates `['instrument-search']`)
- change `apps/web/CLAUDE.md` (the `/` row; the component's new prop in "Layout")

## Constraints

- The button shows only for an approved admin from `useMe` (pattern `SafetyPagePage`); none while `me` loads or fails.
- `onNotFound` is optional: when given, a 404 calls it instead of the in-place `alert` with "Back to pages to review"; the three existing callers stay unchanged and their tests pass untouched.
- The outcome ("<name> was deleted." / "<name> was not found. It may have been deleted already.") is a page-level `role="status"` with `tabIndex={-1}` that takes the focus once shown, because the row with the old focus leaves; it is cleared by the next search or filter change.
- After success or a 404 the search query reloads (invalidation); the search text and filters in the address are untouched.
- Other failures keep the S05.3 AC7 texts (`delete-messages.ts`) in the confirmation.
- Component tests titled `S06.3 AC<n>` with MSW: who sees the button, also while `me` loads or fails (AC1); open, Cancel, Escape, focus (AC2); success with the reload, message and focus (AC3); 404 (AC4); each AC5 failure.
- Schema change: no.

## Out of scope

Escape with the focus outside (FE-02); e2e (FE-03).

## Implementation notes

**Files changed:**

- `apps/web/src/pages/search/SearchResultRow.tsx`
- `apps/web/src/pages/search/SearchPage.tsx`
- `apps/web/src/pages/search/SearchPage.test.tsx`
- `apps/web/src/components/DeletePageConfirmation.tsx`
- `apps/web/src/components/DeletePageConfirmation.test.tsx`
- `apps/web/src/api/instruments.ts`
- `apps/web/CLAUDE.md`

**Differences from the ticket:**

- None.
