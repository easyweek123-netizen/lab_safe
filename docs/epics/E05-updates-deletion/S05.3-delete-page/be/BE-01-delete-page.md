---
id: BE-01
story: S05.3
layer: be
status: done # todo | doing | done
depends_on: []
covers: [AC3, AC4, AC5, AC6, AC8]
updated: 2026-11-26
---

# BE-01 Delete a page

**Goal:** an approved admin deletes a published page with everything that belongs to it, in one transaction; everyone else is refused and every later reader gets 404. **Contract:** [story.md](../story.md#api-contract)

## Files

- change `packages/shared/src/schemas/instruments.ts`, `instruments.test.ts` (`DeletedInstrument`)
- create `apps/api/src/modules/review/admin-instruments.controller.ts`, `instrument-deletion.service.ts`
- change `apps/api/src/modules/review/review.module.ts`
- create `apps/api/test/delete-page.int.test.ts`
- change `apps/api/CLAUDE.md` (module list: delete in `review`)

## Constraints

- `@Admin()` on the controller; `DELETE :slug` parses `InstrumentSlugParam`; 200 `DeletedInstrument`.
- One `dataSource.transaction` (design "Data models", E05-D1, E05-D6): find the instrument by `slug` (none → 404); lock its revisions `FOR UPDATE` ordered by id, then the instrument; keep the live version's name for the answer; clear `slug` and `published_revision_id`; delete the revisions (hazard and PPE rows cascade) and the instrument; delete the photos those revisions showed that no remaining revision shows. Read the revisions and photos to remove only after the instrument lock, so a revision committed meanwhile goes too. No query inside a loop.
- A concurrent approve, `PUT` or suggest either finishes first or gets 404 afterwards; nothing waits in the other lock order.
- Log the instrument id and the admin's id only.
- Tests titled `S05.3 AC<n>`: the 200 body; no instrument, revision, child row or photo of it left, a photo shared with another instrument kept (AC3); the anonymous 404s for the page, the API and all three photos, the queue and the author's list without the update, `GET /submissions/:id` 404 to author and admin (AC4); preview, approve, reject and the author's `PUT` 404 after the delete, also with the `version` read before it; delete and approve at the same moment end in one of the two allowed outcomes with no 500 (AC5); the refusal matrix with nothing deleted, 404 for unknown, unpublished and already deleted, 400, foreign origin (AC6); a new page with the same name gets the freed slug and only its own content (AC8).
- Schema change: no.

## Out of scope

The web (FE-01, FE-02); deletion requests (S05.4).

## Implementation notes

**Files changed:**

- packages/shared/src/schemas/instruments.ts
- packages/shared/src/schemas/instruments.test.ts
- apps/api/src/modules/review/admin-instruments.controller.ts
- apps/api/src/modules/review/instrument-deletion.service.ts
- apps/api/src/modules/review/deleted-instrument.response.ts
- apps/api/src/modules/review/review.module.ts
- apps/api/test/delete-page.int.test.ts
- apps/api/CLAUDE.md

**Differences from the ticket:**

- Added `deleted-instrument.response.ts` (`toDeletedInstrumentResponse`) for the "Output" coding rule; the ticket's file list did not name it.
- The live version's name is read after the instrument lock, so a concurrent approval that committed first gives the newer name.
- `DELETE` passes the origin check only with `Content-Type: application/json` (as for every mutating route); the tests send it, as FE-01's `apiSend` will.
- Known gap (minor, not fixed): if, at the same moment as the delete, the author saves another page of theirs with a photo the deleted page showed, one of the two transactions can fail on the photo's foreign key (500). The ownership check does not lock the photo; locking it would touch `PhotosService` outside this ticket.
- Schema change: none.
