---
id: FE-03
story: S05.1
layer: fe
status: done # todo | doing | done
depends_on: [FE-02]
covers: [AC8, AC11]
updated: 2026-11-26
---

# FE-03 Suggest journey and photo checks

**Goal:** the suggest journey runs in the browser at both widths, and every public photo check proves the image loaded. **Contract:** [story.md](../story.md#api-contract)

## Files

- create `e2e/tests/suggest-update.spec.ts`
- change `e2e/helpers/review.ts` (`expectPhotoLoaded`; a helper that suggests an update through the API for later specs)
- change `e2e/tests/publish.spec.ts`, `review-journey.spec.ts` (use `expectPhotoLoaded` wherever they check a public page's photo)
- change `apps/web/CLAUDE.md` (Tests: the new helpers)

## Constraints

- The journey of AC11 end to end, with a unique page name (`uniquePageName`) published by `apiContributor` and `approveThroughApi`; the anonymous checks in a fresh context with the project's viewport (AC8).
- `expectPhotoLoaded` fails unless the `img` has `naturalWidth > 0` (S04.1 F2).
- A no-sideways-scroll check on `/contribute` with row actions and on the suggest page.
- Tests titled `S05.1 AC8`, `S05.1 AC11`.
- Schema change: no.

## Out of scope

The review journey (S05.2).

## Implementation notes

**Files changed:**

e2e/tests/suggest-update.spec.ts
e2e/helpers/review.ts
e2e/tests/publish.spec.ts
e2e/tests/review-journey.spec.ts
e2e/tests/review-queue.spec.ts
apps/web/CLAUDE.md
docs/epics/E04-review-publish/S04.1-review-queue-preview/review.md

**Differences from the ticket:**

- `publish.spec.ts` S04.2 AC15 asserted that the approved row in "My submissions" has exactly one link; S05.1 AC1 (FE-01) adds "Suggest an update" to that row, so it failed. It now asserts exactly two links and that the second is "Suggest an update" to `/contribute/suggest-update/<slug>` (not loosened: still an exact count, plus the new link's address).
- `expectPhotoLoaded` replaces the public page photo checks (two in `publish.spec.ts`, one in `review-journey.spec.ts`); the admin preview and form photo checks keep their `src` checks, as they are not public pages. The suggest form's live photo is also checked with it.
- The API helper is `apiContributor(...).suggestUpdate(slug, name, { safeOperation? })` (it uploads a new photo); `ApiPageOptions` gained `safeOperation`, and `ApiContributor` exposes `api`, the contributor's request context, so a test can read the pending update's photo as its author.
- Besides the journey, a second test `S05.1 AC8` suggests the update through the API and checks the public page, the API body byte for byte, the old photo loaded, the new photo 404 for an anonymous visitor and 200 for its author.
- The journey also checks AC5's direct open of the suggest page ("This page already has an update in progress." with "Open your update").
- Review F1 (round 1): the admin preview's photo in `review-queue.spec.ts` (S04.1 AC4) now uses `expectPhotoLoaded` too, as AC11 names the E04 specs; S04.1 F2 is ticked as fixed.
- The specs passed on their first run: FE-01 and FE-02 had already built the UI, so there was no red step.
