---
id: FE-03
story: S05.2
layer: fe
status: done # todo | doing | done
depends_on: [BE-02, FE-01, FE-02]
covers: [AC1, AC3, AC4, AC5, AC7, AC8, AC11]
updated: 2026-11-26
---

# FE-03 Update journey

**Goal:** the update journey, the save after a rejection and the reload failure run in the browser at both widths. **Contract:** [story.md](../story.md#api-contract)

## Files

- create `e2e/tests/update-journey.spec.ts`
- change `e2e/helpers/review.ts` only for a step shared with S05.3 or S05.4

## Constraints

- The AC11 journey with a unique page name and the S05.1 helpers; the anonymous checks in a fresh context with the project's viewport; `expectPhotoLoaded` for the new photo, and a 404 for the old photo's address (AC7).
- The rename of AC8 as its own test, also with a unique name.
- AC5: the author's edit form open → the admin rejects through the API → "Save changes" → "Pending" in "My submissions" → the admin's preview shows the change.
- AC10: offline with `context.setOffline`, as `network-drop.spec.ts` does.
- A no-sideways-scroll check on the preview with the live version shown.
- Tests titled `S05.2 AC<n>`.
- Schema change: no.

## Out of scope

Deleting (S05.3).

## Implementation notes

**Files changed:**

- e2e/tests/update-journey.spec.ts

**Differences from the ticket:**

- `e2e/helpers/review.ts` is unchanged: the spec's own steps (open an update's preview with h1 "Review an update", show the live version, reject through the API, the author's `PUT` of a new Safe operation text) are not used by S05.3 or S05.4, so they stay local to the spec. `rejectThroughApi` logs in as `TEST_ADMIN` with its own request context, because `setupAdminApi` in `review.ts` is not exported.
- AC5 runs as two tests, one for an update and one for a new page ("the same holds for a pending new page").
- AC10's `status` "Loading…" is checked by holding the "Try again" request with `page.route` until the status was seen.
- The tests passed on their first run: FE-01, FE-02 and the BE tickets had already built what they check; this ticket only adds the browser journeys.
