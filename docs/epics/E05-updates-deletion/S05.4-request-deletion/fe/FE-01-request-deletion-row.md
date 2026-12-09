---
id: FE-01
story: S05.4
layer: fe
status: done # todo | doing | done
depends_on: [BE-02]
covers: [AC1, AC5, AC7, AC10]
updated: 2026-11-26
---

# FE-01 Request deletion in My submissions

**Goal:** a contributor's live row offers "Request deletion" with a confirmation and shows the request's state; an admin's row never does. **Contract:** [story.md](../story.md#api-contract)

## Files

- change `apps/web/src/api/submissions.ts` (`useRequestDeletion`)
- change `apps/web/src/pages/contribute/LivePageActions.tsx`, `MySubmissions.test.tsx`
- create `apps/web/src/pages/contribute/RequestDeletionConfirmation.tsx`
- change `apps/web/src/test/msw.ts`
- change `apps/web/CLAUDE.md` (page list: `/contribute`)

## Constraints

- From `livePage.deletionRequest` only: none or `REJECTED` → "Request deletion" (with "Deletion request rejected" and the note, line breaks kept, when rejected); `PENDING` → "Deletion requested". Only when `useMe` is a contributor; an admin's row has "Delete page" (S05.3).
- The confirmation follows `DeletePageConfirmation` for focus, Escape and one `alert` at a time; the AC1 and AC10 texts; the success `status` in the row.
- `useRequestDeletion`: `networkMode: 'always'`, success invalidates "My submissions".
- Component tests titled `S05.4 AC<n>` with MSW: each state and the confirmation (AC1, AC5), no button for an admin (AC7), each failure message (AC10).
- Schema change: no.

## Out of scope

The admin's side (FE-02).

## Implementation notes

**Files changed:**

apps/web/src/api/submissions.ts
apps/web/src/pages/contribute/LivePageActions.tsx
apps/web/src/pages/contribute/RequestDeletionConfirmation.tsx
apps/web/src/components/deletion-request-messages.ts
apps/web/src/pages/contribute/MySubmissions.test.tsx
apps/web/src/test/msw.ts
apps/web/CLAUDE.md

**Differences from the ticket:**

- New file `apps/web/src/components/deletion-request-messages.ts` (not in the ticket's list): the AC10 `alert` texts, in `components/` because FE-02's request page shows the same ones (AC10 covers both). The 404 text reuses `PAGE_DELETED_MESSAGE`.
- `liveSubmissionsFixture` in `msw.ts` takes the `deletionRequest` as a second argument; `INSTRUMENT_DELETION_REQUEST` and `deletionRequestFixture` were added.
- The success `status` "Deletion of <name> was requested." shows once My submissions answers with the request pending (the mutation settles after that reload), and takes the focus, since the confirmation it replaces had it. If that reload fails, the row keeps "Request deletion" and the status is not shown; pressing it again gives the server's 409 text.
