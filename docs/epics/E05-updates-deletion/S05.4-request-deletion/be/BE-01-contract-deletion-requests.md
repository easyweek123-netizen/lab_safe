---
id: BE-01
story: S05.4
layer: be
status: done # todo | doing | done
depends_on: []
covers: [AC1, AC5, AC6]
updated: 2026-11-26
---

# BE-01 Contract, the deletion requests table and My submissions

**Goal:** the shared contract of this story exists, the table `deletion_requests` holds at most one request per page, and the author's live row carries the request's state. **Contract:** [story.md](../story.md#api-contract)

## Files

- change `packages/shared/src/errors.ts`, `packages/shared/src/schemas/submissions.ts`, `review.ts` and their `*.test.ts`
- create `apps/api/src/modules/instruments/deletion-request.entity.ts`
- create `apps/api/src/db/migrations/<timestamp>-CreateDeletionRequests.ts`; change `apps/api/src/db/migrations/index.ts`
- change `apps/api/src/modules/submissions/submissions.module.ts` (`forFeature`), `submissions.service.ts` (`listMine`), `submission.response.ts`
- create `apps/api/test/deletion-requests-table.int.test.ts`; change `apps/api/test/submissions.int.test.ts`
- change `apps/web/src/test/msw.ts`, `apps/web/src/pages/admin-review/ReviewQueueRow.tsx` (the label for the new kind, so the type check passes)

## Constraints

- The table as in design "Data models" (E05-D4): unique `instrument_id` with `ON DELETE CASCADE`, `requested_by` `RESTRICT`, the status CHECK built from `DELETION_REQUEST_STATUSES` with `sqlList`, a review CHECK of the same shape as `instrument_revisions_review_check` without `APPROVED`, the `(status, requested_at)` index, `created_at` and `updated_at`. Constraint names identical in the entity and the migration; `down` drops the table. Generating it needs the user's approval; show the file before `db:migrate`.
- `listMine` stays one query: it joins the instrument's deletion request and maps it to `livePage.deletionRequest` on the live row only; `reviewNote` only when `REJECTED`.
- `ReviewQueueRow` labels `DELETION_REQUEST` "Deletion request"; its link by kind comes in FE-02.
- Tests titled `S05.4 AC<n>`: the shared schemas (AC1, AC5); the table refuses a second row for one instrument, a pending row with a note and a rejected one without, and is emptied when its instrument is deleted (AC6); `livePage.deletionRequest` for none, pending and rejected with the note (AC1, AC5).
- Schema change: yes, migration `CreateDeletionRequests`.

## Out of scope

The routes (BE-02, BE-03).

## Implementation notes

**Files changed:**

- packages/shared/src/errors.ts
- packages/shared/src/schemas/submissions.ts
- packages/shared/src/schemas/submissions.test.ts
- packages/shared/src/schemas/review.ts
- packages/shared/src/schemas/review.test.ts
- apps/api/src/modules/instruments/deletion-request.entity.ts
- apps/api/src/modules/instruments/instrument.entity.ts
- apps/api/src/db/migrations/1795722427001-CreateDeletionRequests.ts
- apps/api/src/db/migrations/index.ts
- apps/api/src/modules/submissions/submissions.module.ts
- apps/api/src/modules/submissions/submissions.service.ts
- apps/api/src/modules/submissions/submission.response.ts
- apps/api/test/deletion-requests-table.int.test.ts
- apps/api/test/submissions.int.test.ts
- apps/api/test/pending-update.int.test.ts
- apps/api/test/update-review.int.test.ts
- apps/web/src/test/msw.ts
- apps/web/src/pages/admin-review/ReviewQueueRow.tsx
- apps/web/src/pages/contribute/MySubmissions.test.tsx

**Differences from the ticket:**

- `LivePage.deletionRequest` is required (nullable, not optional), so every existing exact (`toEqual`) expectation of a live row now includes `deletionRequest: null`: besides `submissions.int.test.ts`, also `pending-update.int.test.ts`, `update-review.int.test.ts` and the web fixture in `MySubmissions.test.tsx` (outside the ticket's file list; only the new field added, nothing loosened).
- `Instrument` gains a non-column property `deletionRequest?`, which `listMine`'s `leftJoinAndMapOne` fills; no schema change. `listMine` moved from `find` to the query builder to make this join; it stays one query with the same columns, filter and order.
- The relation `DeletionRequest.instrument` is `ManyToOne` plus the named unique key `deletion_requests_instrument_id_key`, not `OneToOne`, which would add a unique constraint with a generated name.
- No index on `requested_by` or `reviewed_by`: neither is used in a `WHERE` (the author check uses `instruments.created_by`); only the design's `(status, requested_at)` index.
- The review CHECK uses `btrim(review_note) <> ''` like `instrument_revisions_review_check`: PostgreSQL's `btrim` strips spaces only, so a note of only line breaks passes the CHECK; the shared `RejectSubmissionRequest` (Zod `trim`) refuses it before it reaches the table. The table test checks a note of only spaces.
- The status CHECK is tested through its definition in `pg_constraint`: an unknown status also breaks the review CHECK, which PostgreSQL reports first.
