---
id: FE-01
story: S05.1
layer: fe
status: done # todo | doing | done
depends_on: [BE-01]
covers: [AC1, AC5]
updated: 2026-11-26
---

# FE-01 Updates and the action in My submissions

**Goal:** "My submissions" marks updates and offers "Suggest an update" on the author's live row, opening the open update when there is one. **Contract:** [story.md](../story.md#api-contract)

## Files

- change `apps/web/src/pages/contribute/MySubmissions.tsx`, `MySubmissions.test.tsx`
- create `apps/web/src/pages/contribute/LivePageActions.tsx` (the live row's actions; S05.3 and S05.4 add to it)
- change `apps/web/CLAUDE.md` (page list: `/contribute`)

## Constraints

- Only a row with `livePage` gets actions; the link goes to `/contribute/suggest-update/<slug>`, or to `/contribute/submissions/<openUpdate.id>` when `openUpdate` is set. The web decides nothing else: the server still refuses (`apps/web/CLAUDE.md` "Routing").
- An `UPDATE` row shows "Update" as text next to its name, like the queue's mark (`ReviewQueueRow.tsx`); new pages are not marked (old design question 6, unchanged).
- Buttons and links at least 44 px tall; nothing scrolls sideways at 375 px.
- Component tests titled `S05.1 AC<n>` with MSW: the mark and the link for each `livePage` state, no action on a row without it (AC1, AC5).
- Schema change: no.

## Out of scope

The suggest page (FE-02); deletion actions (S05.3, S05.4).

## Implementation notes

**Files changed:**

apps/web/src/pages/contribute/MySubmissions.tsx
apps/web/src/pages/contribute/MySubmissions.test.tsx
apps/web/src/pages/contribute/LivePageActions.tsx
apps/web/CLAUDE.md

**Differences from the ticket:**

- None in scope. The live row's actions show only when the row also has a `slug` (an approved row always has one per the contract); a live row without one would get no action, like the name link.
- The "Suggest an update" link keeps the same text whether it opens the suggest page or the open update (AC5 says the author presses "Suggest an update" again). `/contribute/suggest-update/:slug` is not routed yet (FE-02), so following it before FE-02 shows "Page not found".
