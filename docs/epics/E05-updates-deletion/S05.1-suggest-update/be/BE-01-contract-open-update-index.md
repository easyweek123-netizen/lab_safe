---
id: BE-01
story: S05.1
layer: be
status: done # todo | doing | done
depends_on: []
covers: [AC1, AC6]
updated: 2026-11-26
---

# BE-01 Contract, the one-open-update index and My submissions

**Goal:** the shared contract of this story exists, "My submissions" carries each row's kind and, on the live row, the open update, and the database refuses a second open update of one instrument. **Contract:** [story.md](../story.md#api-contract)

## Files

- change `packages/shared/src/errors.ts`, `packages/shared/src/schemas/submissions.ts`, `submissions.test.ts`
- change `apps/api/src/modules/instruments/instrument-revision.entity.ts`, `instrument.entity.ts` (doc comment only)
- create `apps/api/src/db/migrations/<timestamp>-AddOneOpenUpdateIndex.ts`; change `apps/api/src/db/migrations/index.ts`
- change `apps/api/src/modules/submissions/submissions.service.ts` (`listMine`), `submission.response.ts`
- create `apps/api/test/open-update-index.int.test.ts`; change `apps/api/test/submissions.int.test.ts`
- change `apps/web/src/test/msw.ts` and web fixtures only where the new fields make a `SubmissionSummary` fixture invalid

## Constraints

- `UPDATE_IN_PROGRESS` joins `ErrorCode` with a comment naming S05.1. `SubmissionSummary` gains `kind` and `livePage` exactly as in the contract.
- The entity declares the unique partial index `instrument_revisions_one_open_update_idx` on `instrument_id` where `kind = 'UPDATE' AND status IN ('PENDING', 'REJECTED')` (design E05-D2); the generated migration creates exactly that and its `down` drops it. Generating it needs the user's approval; show the file before `db:migrate` (`apps/api/CLAUDE.md` "Database").
- `listMine` stays one query: it also selects `kind` and the instrument's `published_revision_id`; `livePage` is computed in the mapper from the rows already loaded (every revision of a page is its author's, E05-D3). No query in a loop.
- Fix the `Instrument` doc comment that says E05 adds `deleted_at` (E05-D1).
- Tests titled `S05.1 AC<n>`: the shared schemas (AC1, AC6); `kind` and `livePage` on the live row only, `openUpdate` for a pending update, `null` on older approved rows (AC1); a second open `UPDATE` of one instrument inserted straight into the table fails on the index, a pending and a rejected one together fail, an approved and a pending one together pass (AC6).
- Schema change: yes, migration `AddOneOpenUpdateIndex`.

## Out of scope

The route (BE-02).

## Implementation notes

**Files changed:**

- packages/shared/src/errors.ts
- packages/shared/src/schemas/submissions.ts
- packages/shared/src/schemas/submissions.test.ts
- apps/api/src/modules/instruments/instrument-revision.entity.ts
- apps/api/src/modules/instruments/instrument.entity.ts
- apps/api/src/db/migrations/1795702553949-AddOneOpenUpdateIndex.ts
- apps/api/src/db/migrations/index.ts
- apps/api/src/modules/submissions/submissions.service.ts
- apps/api/src/modules/submissions/submission.response.ts
- apps/api/test/open-update-index.int.test.ts
- apps/api/test/submissions.int.test.ts
- apps/api/test/submission-edit.int.test.ts
- apps/api/test/rejected-pages.int.test.ts
- apps/api/test/safety-page-tables.int.test.ts
- apps/web/src/test/msw.ts
- apps/web/src/pages/contribute/MySubmissions.test.tsx

**Differences from the ticket:**

- `LivePage` is exported as its own schema (and type) from `submissions.ts`, so S05.4 can extend it and the web can name it.
- The mapper is `toMySubmissionsResponse(rows)`, which finds each instrument's open update among the loaded rows and calls `toSubmissionSummaryResponse(row, openUpdate)`; `listMine` is still one query.
- Existing exact-match expectations of `GET /api/submissions/mine` (`submissions.int.test.ts` S03.1 AC16, `submission-edit.int.test.ts` S03.2 AC4, `rejected-pages.int.test.ts` S04.3 AC4 and AC6) and the shared S03.1/S04.2/S04.3 summary fixtures gained `kind: 'NEW'` and `livePage: null`, because both fields are now required. `safety-page-tables.int.test.ts` S03.1 AC13 lists the new index among the table's indexes and now finds the `instrument_id` and `submitted_by` definitions by name instead of by position. No assertion was removed or loosened.
- The AC1 tests create the extra `UPDATE` revisions straight in the table (copying the approved row), since the route arrives in BE-02.
- The migration was generated with `db:generate` and reformatted with Prettier (single quotes, `import type`), like the earlier migrations; it has not been run on the development database.
