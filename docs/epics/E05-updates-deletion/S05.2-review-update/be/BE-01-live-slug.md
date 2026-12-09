---
id: BE-01
story: S05.2
layer: be
status: done # todo | doing | done
depends_on: []
covers: [AC2]
updated: 2026-11-26
---

# BE-01 The live slug in the preview

**Goal:** the admin's preview of an update names the address of its live version, so the web can show the two side by side. **Contract:** [story.md](../story.md#api-contract)

## Files

- change `packages/shared/src/schemas/review.ts`, `review.test.ts`
- change `apps/api/src/modules/review/review.service.ts` (`read`), `review.response.ts`
- change `apps/api/test/review-queue.int.test.ts` (or the preview's existing test file)
- change `apps/web/src/test/msw.ts` and web fixtures only where `liveSlug` makes a `ReviewSubmission` fixture invalid

## Constraints

- `liveSlug` is the instrument's `slug` for an `UPDATE` revision and null for a `NEW` one, also after a new page is approved (design E05-D5).
- `read` stays one query: it joins the instrument and selects only its `slug`.
- Tests titled `S05.2 AC2`: the schema; `liveSlug` for an update and null for a new page, pending and approved.
- Schema change: no.

## Out of scope

The review rules (BE-02); the web (FE-01).

## Implementation notes

**Files changed:**

- packages/shared/src/schemas/review.ts
- packages/shared/src/schemas/review.test.ts
- apps/api/src/modules/review/review.service.ts
- apps/api/src/modules/review/review.response.ts
- apps/api/test/review-queue.int.test.ts
- apps/web/src/test/msw.ts

**Differences from the ticket:**

- `read` selects the instrument's `id` as well as its `slug`: TypeORM needs the primary key to build the joined entity. It is not returned.
