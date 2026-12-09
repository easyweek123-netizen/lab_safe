---
id: BE-02
story: S05.2
layer: be
status: done # todo | doing | done
depends_on: [BE-01]
covers: [AC1, AC3, AC4, AC5, AC6, AC7, AC8, AC9]
updated: 2026-11-26
---

# BE-02 Review rules for updates, proven

**Goal:** prove that the E04 queue, reject, resubmit and approve work for updates as the story says, including a rename and a save after a rejection. **Contract:** [story.md](../story.md#api-contract)

## Files

- create `apps/api/test/update-review.int.test.ts`
- change `apps/api/src/modules/review/review.service.ts` or `submissions.service.ts` only if a test shows a rule broken (record it in the notes)

## Constraints

- Each test calls the server directly with Supertest, with pages published through the S05.1 helper.
- Tests titled `S05.2 AC<n>`:
  - AC1: queue order with new pages and updates, by last submission then id.
  - AC3, AC4: reject an update (empty note 400, note 200), the author's list with the note and `livePage.openUpdate` `REJECTED`, resubmit moves it in the queue; the public body unchanged at each step.
  - AC5: a `PUT` from the edit form after a rejection, for an update and for a new page: `PENDING`, no note, new `submittedAt`, in the queue, and the preview shows the saved text.
  - AC6: the rejected update's public leak checks and its `GET`/`PUT`/photo matrix (as S05.1 AC8, AC9).
  - AC7: after approval, the public body has the new text, the new photo and today's approval; the old photo 404 to anonymous, 200 to the owner and an admin; `PUT` 409 `ALREADY_REVIEWED`; the update's row is the live row with `openUpdate` null; a new suggest is 201.
  - AC8: the rename keeps `rotary-evaporator`, the public name is new, `rotary-evaporator-r-300` 404.
  - AC9: the refusal matrix for queue, preview, approve and reject of an update, nothing changed; `ALREADY_REVIEWED` and `SUBMISSION_CHANGED` for updates.
- Schema change: no.

## Out of scope

The web (FE-01–FE-03).

## Implementation notes

**Files changed:**

- apps/api/test/update-review.int.test.ts

**Differences from the ticket:**

- No change to `review.service.ts` or `submissions.service.ts`: every new test passed against the code as it was, so no rule was broken for updates.
- AC1's order by date and by id uses `UPDATE instrument_revisions SET submitted_at` in the test (as `review-queue.int.test.ts` does) to set fixed dates and a tie.
- AC9 also checks that deciding a rejected update (not only an approved one) is 409 `ALREADY_REVIEWED`, and that the reloaded version approves after `SUBMISSION_CHANGED`.
