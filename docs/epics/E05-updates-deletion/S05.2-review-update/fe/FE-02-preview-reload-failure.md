---
id: FE-02
story: S05.2
layer: fe
status: done # todo | doing | done
depends_on: [FE-01]
covers: [AC10]
updated: 2026-11-26
---

# FE-02 A reload of the preview that fails

**Goal:** after "This page changed since you opened it.", a failed "Reload the page" says so and hides the old preview until the current version is loaded (S04.2 F3). **Contract:** [story.md](../story.md#api-contract)

## Files

- change `apps/web/src/pages/admin-review-submission/ReviewSubmissionPage.tsx`, `DecisionPanel.tsx`, `decision-messages.ts`, `ReviewSubmissionPage.test.tsx`
- change `apps/web/CLAUDE.md` (page list: `/admin/review/:id`)

## Constraints

- The page holds a reload state (`useState`: idle, reloading, failed). "Reload the page" and "Try again" refetch and wait for the result; reloading shows `status` "Loading…"; failed shows the AC10 `alert` with "Try again" and neither the decision panel nor the preview nor the live version; success returns to idle with the new `version`.
- A failed ordinary background refresh still keeps the preview (E03-D7); only a reload the admin asked for behaves this way.
- Component tests titled `S05.2 AC10`: the 409, a failing reload hides the old preview and shows the message, "Try again" succeeds and "Approve" sends the new version.
- Schema change: no.

## Out of scope

The e2e journey (FE-03).

## Implementation notes

**Files changed:**

apps/web/src/pages/admin-review-submission/ReviewSubmissionPage.tsx
apps/web/src/pages/admin-review-submission/DecisionPanel.tsx
apps/web/src/pages/admin-review-submission/decision-messages.ts
apps/web/src/pages/admin-review-submission/ReviewSubmissionPage.test.tsx
apps/web/src/api/review.ts
apps/web/CLAUDE.md

**Differences from the ticket:**

- `apps/web/src/api/review.ts` was not in the ticket's file list: `useReviewSubmission` now has `networkMode: 'always'`. With TanStack's default (`'online'`) a reload while offline pauses and stays at "Loading…" until the connection returns, so AC10's offline failure would never show. Side effect: a first load of the preview while offline now shows "Couldn't load this page, try again." with Retry instead of waiting; a failed background refresh still keeps the preview (E03-D7).
- While reloading, the submitter line is hidden as well as the decision panel, the preview and the live version; only the h1 and `status` "Loading…" show. The h1 keeps "Review an update" / "Review a new page" from the cached `kind`.
- `DecisionPanel.tsx` changed only in the `onReload` comment; the panel is unmounted during the reload, so a new one starts with no failed decision.
