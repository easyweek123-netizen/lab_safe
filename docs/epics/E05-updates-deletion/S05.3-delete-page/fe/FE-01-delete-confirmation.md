---
id: FE-01
story: S05.3
layer: fe
status: done # todo | doing | done
depends_on: [BE-01]
covers: [AC1, AC2, AC3, AC7]
updated: 2026-11-26
---

# FE-01 The delete confirmation

**Goal:** admins get "Delete page" with a confirmation at the end of the public page and in their own live rows in "My submissions"; nobody else sees it. **Contract:** [story.md](../story.md#api-contract)

## Files

- change `apps/web/src/api/client.ts`, `client.test.ts` (`apiSend` accepts `DELETE`)
- change `apps/web/src/api/instruments.ts` (`useDeleteInstrument`)
- create `apps/web/src/components/DeletePageConfirmation.tsx`, `DeletePageConfirmation.test.tsx`
- change `apps/web/src/pages/safety-page/SafetyPagePage.tsx`, `SafetyPagePage.test.tsx`
- change `apps/web/src/pages/contribute/LivePageActions.tsx`, `MySubmissions.test.tsx`
- change `apps/web/src/test/msw.ts`
- change `apps/web/CLAUDE.md` (page list: `/instruments/:slug`, `/contribute`; Layout: the shared component)

## Constraints

- The button shows only when `useMe` says an approved admin; the server still decides (`apps/web/CLAUDE.md` "Routing").
- `DeletePageConfirmation` takes the slug, the name and what to do after success; it holds the AC2 focus and Escape behaviour and the AC7 messages (one `alert` at a time, pattern `decision-messages.ts`).
- `useDeleteInstrument`: `networkMode: 'always'`; on success it removes the page's published query and invalidates the queue and "My submissions"; the caller navigates to `/admin/review` with the confirmation in the router state (pattern `DecisionPanel`).
- At the end of `SafetyPagePage`, so the first screen at 375 px is unchanged; buttons at least 44 px tall.
- Component tests titled `S05.3 AC<n>` with MSW: who sees the button, also while `me` loads or fails (AC1); open, Cancel, Escape and focus (AC2); confirm and the navigation (AC3); each failure message (AC7).
- Schema change: no.

## Out of scope

The 404s on open forms and the e2e journey (FE-02).

## Implementation notes

**Files changed:**

- apps/web/src/api/client.ts
- apps/web/src/api/client.test.ts
- apps/web/src/api/instruments.ts
- apps/web/src/components/DeletePageConfirmation.tsx
- apps/web/src/components/DeletePageConfirmation.test.tsx
- apps/web/src/components/delete-messages.ts
- apps/web/src/pages/safety-page/SafetyPagePage.tsx
- apps/web/src/pages/safety-page/SafetyPagePage.test.tsx
- apps/web/src/pages/contribute/LivePageActions.tsx
- apps/web/src/pages/contribute/MySubmissions.tsx
- apps/web/src/pages/contribute/MySubmissions.test.tsx
- apps/web/src/test/msw.ts
- apps/web/CLAUDE.md

**Differences from the ticket:**

- Added `src/components/delete-messages.ts` (the AC7 texts and `deleteFailure`, pattern `decision-messages.ts`); the ticket's file list did not name it.
- `MySubmissions.tsx` changed too: it passes the live row's `name` to `LivePageActions`, which the heading "Delete <name>?" needs.
- `DeletePageConfirmation` also takes `headingLevel` (2 on the public page under its h1, 3 in a row under the h2 "My submissions"), so headings stay in order.
- `apiSend('DELETE', …)` sends `Content-Type: application/json` and the body `{}`, as for POST and PUT, so the server's origin check passes (BE-01 note).
- `useDeleteInstrument` imports `REVIEW_QUEUE_KEY` from `review.ts`, which imports `publishedPageKey` from `instruments.ts`; the two modules import each other, but only use the values inside functions, so the cycle is harmless.
- After success both buttons stay disabled until the caller has navigated away.
- Escape is ignored while the delete is being sent (both buttons are disabled then too).
- No e2e spec: the delete journey is FE-02.
