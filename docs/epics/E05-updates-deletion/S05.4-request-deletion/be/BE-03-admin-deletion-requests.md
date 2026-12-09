---
id: BE-03
story: S05.4
layer: be
status: done # todo | doing | done
depends_on: [BE-02]
covers: [AC3, AC4, AC5, AC6, AC8]
updated: 2026-11-26
---

# BE-03 Deletion requests for admins

**Goal:** admins see deletion requests in the one review queue, open one with the live page, and reject it with a note; deleting the page ends it. **Contract:** [story.md](../story.md#api-contract)

## Files

- create `apps/api/src/modules/review/admin-deletion-requests.controller.ts`, `deletion-requests-review.service.ts`
- change `apps/api/src/modules/review/review.module.ts` (import `InstrumentsModule`; `DeletionRequest` in `forFeature`), `review.service.ts` (`queue`), `review.response.ts`
- create `apps/api/test/admin-deletion-requests.int.test.ts`; change `apps/api/test/review-queue.int.test.ts`

## Constraints

- `@Admin()` on the controller; `GET deletion-requests/:id` and `POST deletion-requests/:id/reject` parse `DeletionRequestIdParam` and `RejectSubmissionRequest`.
- `queue`: two queries (pending revisions; pending requests with the published revision's name and the requester), merged by date then id (design "Performance"). Never content, photos or emails.
- `GET` reads the request with the requester's id and name, then the page through `PublishedInstrumentsQuery.findBySlug` (I1); unknown → 404.
- Reject: one conditional `UPDATE … WHERE id AND status = 'PENDING' RETURNING id` (pattern `ReviewService.reject`); none → 404 or 409 `ALREADY_REVIEWED`. Log ids only, never the note.
- Tests titled `S05.4 AC<n>`: the queue with all three kinds in order (AC3); the read body (AC4); reject, the note in the author's list, deciding twice, a long note (AC5); delete through `DELETE /admin/instruments/:slug` removes the request, then `GET` 404 (AC6); the refusal matrix for the three admin routes, 404 and 400 (AC8).
- Schema change: no.

## Out of scope

The web (FE-01–FE-03).

## Implementation notes

**Files changed:**

- apps/api/src/modules/review/admin-deletion-requests.controller.ts
- apps/api/src/modules/review/deletion-requests-review.service.ts
- apps/api/src/modules/review/review.module.ts
- apps/api/src/modules/review/review.service.ts
- apps/api/src/modules/review/review.response.ts
- apps/api/test/admin-deletion-requests.int.test.ts
- apps/api/test/review-queue.int.test.ts

**Differences from the ticket:**

- The 409 of a second reject says "This request has already been reviewed." (the wording of AC4's state), not the revisions' "This page has already been reviewed."; the code stays `ALREADY_REVIEWED`.
- `GET /admin/deletion-requests/:id` answers a request of any status (a `REJECTED` one too, so the web can show "This request has already been reviewed."); the review note is never in it. It is two queries: the request with its requester and slug, then `PublishedInstrumentsQuery.findBySlug`.
- The queue's request query joins the live name through the existing relation `Instrument.publishedRevision` (the composite key `(id, published_revision_id)`), which until now only declared the foreign key; no schema change. A request whose instrument has no published revision is left out (cannot happen while the request exists, since it needs a published page and is deleted with it).
- The merge sorts the two lists by the ISO date string, then the id as a lowercase string, which is the order PostgreSQL gives uuids.
- `CLAUDE.md` already lists this ticket's files (BE-02); unchanged.
