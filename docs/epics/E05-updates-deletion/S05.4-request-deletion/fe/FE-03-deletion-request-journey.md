---
id: FE-03
story: S05.4
layer: fe
status: done # todo | doing | done
depends_on: [FE-01, FE-02]
covers: [AC2, AC11]
updated: 2026-11-26
---

# FE-03 Deletion-request journey

**Goal:** the deletion-request journey runs in the browser at both widths. **Contract:** [story.md](../story.md#api-contract)

## Files

- create `e2e/tests/deletion-request.spec.ts`
- change `e2e/helpers/review.ts` only for a step shared with other specs

## Constraints

- The AC11 journey with a unique page name, published by `apiContributor` and `approveThroughApi`; the anonymous checks in a fresh context with the project's viewport, the photo with `expectPhotoLoaded` (AC2).
- No-sideways-scroll checks on "My submissions" with each request state, the confirmation open, and the request's page.
- Tests titled `S05.4 AC<n>`.
- Schema change: no.

## Out of scope

Anything outside the journey.

## Implementation notes

**Files changed:**

- e2e/tests/deletion-request.spec.ts

**Differences from the ticket:**

- `e2e/helpers/review.ts` is unchanged; the spec's steps (open and confirm the request, open the request's page) are used by this spec only, so they live in it.
- Besides AC2 and AC11, the journey also checks along the way AC1 (Cancel, Escape, the focus, the `status`), AC3 (kind, requester, date), AC4 (h1, requester line, photo, "Last approved", the actions), AC5 (the empty note refused next to the field, the confirmation, the note word for word with `white-space: pre-wrap`) and AC6 (pending again with no note, back in the queue, after the deletion `GET /api/admin/deletion-requests/:id` 404).
- Before the second visit to "Pages to review" the admin goes to `/contribute` first: a list already on screen is not polled, so following the header link from `/admin/review` itself does not show the new request (expected behaviour, E04).
