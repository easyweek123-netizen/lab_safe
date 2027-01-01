---
id: FE-02
story: S06.3
layer: fe
status: done # todo | doing | done
depends_on: []
covers: [AC6]
updated: 2026-12-14
---

# FE-02 Escape closes a confirmation from anywhere

**Goal:** Escape closes an open delete or request-deletion confirmation like "Cancel", even after the focus left it (S05.3 B2, epic C16). **Contract:** [story.md](../story.md#api-contract)

## Files

- change `apps/web/src/components/DeletePageConfirmation.tsx`, `DeletePageConfirmation.test.tsx`
- change `apps/web/src/pages/contribute/RequestDeletionConfirmation.tsx`, `MySubmissions.test.tsx`
- change `apps/web/CLAUDE.md` ("Layout": Escape from anywhere)

## Constraints

- While a confirmation is open it listens for Escape on the document, and removes the listener when it closes or unmounts (an effect for a subscription is allowed; it computes nothing). The listener calls the same close as "Cancel": no request, the focus back on the opening button.
- While the request runs ("Deleting…", "Sending…"), Escape does nothing, as today.
- Escape inside the confirmation still works once (no double close).
- Component tests titled `S06.3 AC6`: for each confirmation, focus moved to another element on the page, Escape closes it, nothing is sent (MSW sees no request), the focus returns; Escape while busy does nothing.
- Schema change: no.

## Out of scope

The search rows (FE-01); other dialogs.

## Implementation notes

**Files changed:**

- `apps/web/src/components/DeletePageConfirmation.tsx`
- `apps/web/src/components/DeletePageConfirmation.test.tsx`
- `apps/web/src/pages/contribute/RequestDeletionConfirmation.tsx`
- `apps/web/src/pages/contribute/MySubmissions.test.tsx`
- `apps/web/CLAUDE.md`

**Differences from the ticket:**

- None. Replaced the section `onKeyDown` Escape handler with a document `keydown` listener in `useEffect` (deps `open`, `busy`, and the mutation) so Escape closes once from anywhere while open and is removed while busy or closed; existing in-confirmation Escape tests still pass.
