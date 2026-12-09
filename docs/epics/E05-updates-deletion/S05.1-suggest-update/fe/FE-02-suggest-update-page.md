---
id: FE-02
story: S05.1
layer: fe
status: done # todo | doing | done
depends_on: [BE-02, FE-01]
covers: [AC2, AC3, AC4, AC5, AC6, AC7, AC10]
updated: 2026-11-26
---

# FE-02 The suggest-update page

**Goal:** `/contribute/suggest-update/:slug` shows the author the form filled with the live version and submits it as an update, with every loading, refusal and failure state. **Contract:** [story.md](../story.md#api-contract)

## Files

- create `apps/web/src/pages/suggest-update/SuggestUpdatePage.tsx`, `SuggestUpdatePage.test.tsx`
- change `apps/web/src/App.tsx` (the route under `RequireAccount` contributor level)
- change `apps/web/src/api/instruments.ts` (`useSuggestUpdate`)
- change `apps/web/src/components/safety-page-form/failure-messages.ts` only to show a 409 or 403 server message
- change `apps/web/src/test/msw.ts`
- change `apps/web/CLAUDE.md` (page list: the new route)

## Constraints

- The page reads `useMySubmissions` to find the row with `livePage` and this slug, and `usePublishedPage` for `page.content`; no row → "Only the page's author can suggest an update."; a row with `openUpdate` → "This page already has an update in progress." and "Open your update". The form is filled once from the content (E03-D7, pattern `EditSafetyPagePage`).
- `useSuggestUpdate` follows `useSubmitPage`: `networkMode: 'always'`, no `me` refresh on 401 or 403, success invalidates "My submissions" and goes to `/contribute` with the confirmation in the router state (pattern `NewSafetyPagePage`).
- A slug outside `InstrumentSlugParam` sends no request and shows "Page not found".
- Component tests titled `S05.1 AC<n>`: filled form (AC2), submit and confirmation (AC3), field errors (AC4), open update and not the author (AC5, AC7), the 409 message with values kept (AC6), every state of AC10.
- Schema change: no.

## Out of scope

The e2e journey (FE-03).

## Implementation notes

**Files changed:**

apps/web/src/pages/suggest-update/SuggestUpdatePage.tsx
apps/web/src/pages/suggest-update/SuggestUpdatePage.test.tsx
apps/web/src/App.tsx
apps/web/src/api/instruments.ts
apps/web/src/test/msw.ts
apps/web/CLAUDE.md

**Differences from the ticket:**

- `failure-messages.ts` is unchanged: a 409 already shows the server's message (the AC6 texts), and a 403 keeps the S03.1 AC17 text "Your account can't submit pages." as AC10 asks. The form is only shown to the author's live row, so a 403 `FORBIDDEN` "Only the page's author can suggest an update." on submit can only follow a change elsewhere; it is not shown as the server's text.
- The page also waits for `GET /api/meta/lists` (the form's lists), like the new and edit pages; its failure shows the same load `alert` and Retry.
- An unpublished slug shows "Page not found" before the not-the-author message, so a non-author can't tell an unpublished name from a published one by the message.
- The h1 is "Suggest an update" in every state but "Page not found" (also loading, error, not the author and open update), so the page always has one h1.
