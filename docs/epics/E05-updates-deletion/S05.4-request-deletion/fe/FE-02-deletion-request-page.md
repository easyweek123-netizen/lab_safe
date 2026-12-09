---
id: FE-02
story: S05.4
layer: fe
status: done # todo | doing | done
depends_on: [BE-03]
covers: [AC3, AC4, AC5, AC6, AC10]
updated: 2026-11-26
---

# FE-02 The deletion request in Pages to review

**Goal:** a deletion request is a row of "Pages to review" that opens the live page with "Delete page" and "Reject request". **Contract:** [story.md](../story.md#api-contract)

## Files

- change `apps/web/src/pages/admin-review/ReviewQueueRow.tsx`, `ReviewQueuePage.test.tsx` (link by kind)
- create `apps/web/src/pages/admin-deletion-request/DeletionRequestPage.tsx`, `RejectRequestForm.tsx`, `DeletionRequestPage.test.tsx`
- change `apps/web/src/api/review.ts` (`useDeletionRequest`, `useRejectDeletionRequest`)
- change `apps/web/src/App.tsx` (the route under `RequireAccount` admin level)
- change `apps/web/src/test/msw.ts`
- change `apps/web/CLAUDE.md` (page list: `/admin/review`, the new route)

## Constraints

- The page renders `SafetyPageView` with `headingLevel` 2 from `page`, then `DeletePageConfirmation` (S05.3) and `RejectRequestForm`, which checks the note with `RejectSubmissionRequest` and shows a server `fields: note` next to the field (pattern `DecisionPanel`). Both successes go to `/admin/review` with the confirmation in the router state.
- A malformed id sends no request and shows "Page not found"; a failed background refresh keeps the page (E03-D7).
- Component tests titled `S05.4 AC<n>` with MSW: the row and its link (AC3); every state of the page (AC4); reject with an empty and a real note (AC5); delete from the request (AC6); the failure messages (AC10).
- Schema change: no.

## Out of scope

The e2e journey (FE-03).

## Implementation notes

**Files changed:**

apps/web/src/api/review.ts
apps/web/src/App.tsx
apps/web/src/pages/admin-review/ReviewQueueRow.tsx
apps/web/src/pages/admin-review/ReviewQueuePage.test.tsx
apps/web/src/pages/admin-deletion-request/DeletionRequestPage.tsx
apps/web/src/pages/admin-deletion-request/RejectRequestForm.tsx
apps/web/src/pages/admin-deletion-request/DeletionRequestPage.test.tsx
apps/web/src/test/msw.ts
apps/web/src/components/DeletePageConfirmation.tsx
apps/web/src/components/delete-messages.ts
apps/web/src/components/deletion-request-messages.ts
apps/web/CLAUDE.md

**Differences from the ticket:**

- A `DELETION_REQUEST` row in "Pages to review" says "Requested by <name>" and "Requested <date>" instead of "Submitted …" (AC3 asks for the date it was requested).
- On the request's page a 404 on a background refresh shows "Page not found" (the request is gone with its page, e.g. deleted by another admin or from this page), instead of keeping the stale page with its actions; every other failed refresh keeps the page (E03-D7). The S04.1 preview keeps its page on a 404.
- "This request has already been reviewed." sits under the requester line (as on the preview) with "Back to pages to review"; the actions of a pending request come after the view, in a `section` "Decision".
- The AC10 texts (`deletion-request-messages.ts`) are used for "Reject request" and, after review F1, for "Delete page" too: `DeletePageConfirmation` has an optional `failureFor` prop (default `deleteFailure`, so the public page and the admin's live row keep the S05.3 AC7 texts), and the request's page passes `deletionRequestDeleteFailure` (the AC10 texts, a 404 with "Back to pages to review"). `DeleteFailure` is now an exported type in `delete-messages.ts`.
- No e2e spec here; the journey is FE-03.
