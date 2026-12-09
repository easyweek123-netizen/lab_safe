---
id: BE-02
story: S05.4
layer: be
status: done # todo | doing | done
depends_on: [BE-01]
covers: [AC1, AC2, AC6, AC7, AC9]
updated: 2026-11-26
---

# BE-02 Request deletion

**Goal:** the contributor who posted a published page requests its deletion, or requests it again after a rejection; everyone else, and a second pending request, are refused with nothing stored. **Contract:** [story.md](../story.md#api-contract)

## Files

- create `apps/api/src/modules/submissions/deletion-requests.controller.ts`, `deletion-requests.service.ts`
- change `apps/api/src/modules/submissions/submissions.module.ts`
- create `apps/api/test/request-deletion.int.test.ts`
- change `apps/api/CLAUDE.md` (module list: deletion requests in `submissions` and `review`)

## Constraints

- `@Contributor()`; `POST instruments/:slug/deletion-request` parses `InstrumentSlugParam`; no body.
- One `dataSource.transaction`: the instrument by `slug` locked `FOR UPDATE` (none → 404); `created_by` must be the caller, otherwise 403 with the AC7 message; a caller with role `ADMIN` 403 "Admins delete pages directly."; a `PENDING` request → 409 `DELETION_ALREADY_REQUESTED`; a `REJECTED` one becomes `PENDING` with `requested_at` now and the review columns cleared; none → insert. A 23505 on the unique `instrument_id` maps to the same 409.
- The instrument and its revisions are never written here.
- Log the request and instrument ids only.
- Tests titled `S05.4 AC<n>`: the 201 body (AC1); the public body unchanged (AC2); a re-request after a rejection (AC6); the refusal matrix with nothing stored, 409, two at once, 404, 400, foreign origin (AC7); a request with a pending update, and the update still changed and approved while the request is pending (AC9).
- Schema change: no.

## Out of scope

The admin's side (BE-03); the web.

## Implementation notes

**Files changed:**

- apps/api/src/modules/submissions/deletion-requests.controller.ts
- apps/api/src/modules/submissions/deletion-requests.service.ts
- apps/api/src/modules/submissions/deletion-request.response.ts
- apps/api/src/modules/submissions/submissions.module.ts
- apps/api/test/request-deletion.int.test.ts
- apps/api/CLAUDE.md

**Differences from the ticket:**

- New file `deletion-request.response.ts` (not in the ticket's list) for `toDeletionRequestResponse()`, the rule "map entities with a `to<Name>Response()` function".
- The checks run in the ticket's order: not the author → "Only the page's author can request its deletion."; then role `ADMIN` → "Admins delete pages directly." So an admin who did not post the page gets the not-author message, and the admin who did gets the admin one (AC7).
- A re-request after a rejection also sets `requested_by` to the caller; it is always the same author, since only `created_by` may request.
- The route has no body, but like every POST it needs `Content-Type: application/json` (`RequestOriginGuard`); the tests send it, and the web client must too (FE-01).
- The AC6 test rejects the request with SQL on `labsafe_test`, since the admin's reject route comes in BE-03.
- The `CLAUDE.md` module list also names the admin's files of BE-03 and `DeletionRequest` among the instrument entities, as the ticket's "Files" asks for both modules.
