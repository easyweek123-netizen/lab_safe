---
id: FE-01
story: S05.2
layer: fe
status: done # todo | doing | done
depends_on: [BE-01]
covers: [AC2, AC7]
updated: 2026-11-26
---

# FE-01 Preview with the live version

**Goal:** the admin's preview of an update is titled as one and can show the live version next to it, and an approval never leaves the old public page cached. **Contract:** [story.md](../story.md#api-contract)

## Files

- change `apps/web/src/pages/admin-review-submission/ReviewSubmissionPage.tsx`, `ReviewSubmissionPage.test.tsx`
- create `apps/web/src/pages/admin-review-submission/LiveVersion.tsx`
- change `apps/web/src/api/review.ts` (`useApproveSubmission` also invalidates `publishedPageKey(slug)`)
- change `apps/web/CLAUDE.md` (page list: `/admin/review/:id`)

## Constraints

- h1 by `kind`: "Review an update" or "Review a new page". "Show the live version" only when `liveSlug` is set; its state is local (`useState`).
- `LiveVersion` reads `usePublishedPage(liveSlug)` and renders `SafetyPageView` with `headingLevel` 2 (E05-D5), with the AC2 loading, error and 404 states; no second mapping of the page.
- Layout with Tailwind only: one column below 1024 px, two from `lg`; each version a `section` with an accessible label; no sideways scroll at 375 px.
- Component tests titled `S05.2 AC<n>` with MSW: titles, show and hide, the three live states (AC2); the published page refetched after approve (AC7).
- Schema change: no.

## Out of scope

The reload failure (FE-02); the e2e journey (FE-03).

## Implementation notes

**Files changed:**

- apps/web/src/pages/admin-review-submission/ReviewSubmissionPage.tsx
- apps/web/src/pages/admin-review-submission/ReviewSubmissionPage.test.tsx
- apps/web/src/pages/admin-review-submission/LiveVersion.tsx
- apps/web/src/pages/admin-review-submission/VersionSection.tsx
- apps/web/src/api/review.ts
- apps/web/CLAUDE.md

**Differences from the ticket:**

- New `VersionSection.tsx` (not in the ticket's file list): the `section` with a visible, non-heading label ("Update" / "Live version") that names it through `aria-labelledby`, so both versions keep their title as the h2 under the page's h1. One component per file, used twice.
- The h1 is "Review a new page" while loading (as S04.1 AC6's test expects) and "Review an update" once an `UPDATE` has loaded.
- For an update, the "Update" section is shown even while the live version is hidden; the grid gets `lg:grid-cols-2` only while both are shown.
- `useApproveSubmission` invalidates `publishedPageKey(decision.slug)` with `refetchType: 'all'` and waits for it before the mutation settles, so the navigation to the queue (and the "Open the public page" link) happens with the new page already in the cache. If that refetch fails, the query stays invalid and the public page refetches on mount (it would briefly show the cached old copy only then). Reject does not touch the public page.
- The 404 text "The live version is no longer available." is plain text, not an `alert`, and has no Retry (it is not a failure to retry).
