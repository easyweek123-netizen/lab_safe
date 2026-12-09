---
id: BE-02
story: S05.1
layer: be
status: done # todo | doing | done
depends_on: [BE-01]
covers: [AC3, AC4, AC6, AC7]
updated: 2026-11-26
---

# BE-02 Suggest an update

**Goal:** the page's author creates a pending update of their published page; everyone else, and a second open update, are refused with nothing stored. **Contract:** [story.md](../story.md#api-contract)

## Files

- create `apps/api/src/modules/submissions/instrument-updates.controller.ts`
- change `apps/api/src/modules/submissions/submissions.module.ts`, `submissions.service.ts`
- create `apps/api/test/suggest-update.int.test.ts`
- change `apps/api/test/page-helpers.ts` only to add a helper that publishes a page for a given author
- change `apps/api/CLAUDE.md` (module list: suggest in `submissions`)

## Constraints

- `@Contributor()`; `POST instruments/:slug/updates` parses `InstrumentSlugParam` and `SafetyPageContent` with `ZodValidationPipe`; the controller calls one service method.
- One `dataSource.transaction`, in this order (design sequence diagram): the instrument by `slug` locked `FOR UPDATE` (none → 404); `created_by` must be the caller, otherwise 403 `FORBIDDEN` "Only the page's author can suggest an update."; an `UPDATE` revision `PENDING` or `REJECTED` → 409 `UPDATE_IN_PROGRESS` with the story's two messages; then `checkReferences` and the insert of an `UPDATE`, `PENDING` revision with its child rows, reusing `contentColumns` and `insertChildRows`. The index's 23505 maps to the same 409 (pattern `isEmailTaken` in `users.service.ts`).
- The instrument's `slug` and `published_revision_id` are never written here.
- Log revision and instrument ids only.
- Tests titled `S05.1 AC<n>`: the 201 body and the unchanged instrument (AC3); 400 on fields, and on `photoId` and `labRoomId` together (AC4); 409 for pending and for rejected, nothing stored; two at once give one 201 and one 409 (AC6); the refusal matrix with nothing stored, 404 for unknown and unpublished, 400 for a long slug, a foreign origin 403 (AC7).
- Schema change: no.

## Out of scope

The leak and privacy proofs (BE-03); the web (FE-01–FE-03).

## Implementation notes

**Files changed:**

- apps/api/src/modules/submissions/instrument-updates.controller.ts
- apps/api/src/modules/submissions/submissions.module.ts
- apps/api/src/modules/submissions/submissions.service.ts
- apps/api/test/suggest-update.int.test.ts
- apps/api/test/page-helpers.ts
- apps/api/test/unit/modules/submissions/is-open-update-taken.test.ts
- apps/api/CLAUDE.md

**Differences from the ticket:**

- The index's 23505 mapping is the exported function `isOpenUpdateTaken` in `submissions.service.ts` (as `isEmailTaken` in `users.service.ts`). The instrument lock serialises two updates sent at once, so the integration test cannot reach that branch; a unit test (`test/unit/modules/submissions/is-open-update-taken.test.ts`, not listed in the ticket) covers the mapping instead. The backstop's 409 uses the pending message, since the update that won is pending.
- `publishPage(app, author, adminCookie, overrides)` in `page-helpers.ts` publishes through the real `POST /api/submissions` and the admin's approve route, and returns the revision, instrument, slug and photo ids.
- AC3's "My submissions lists it with Update and Pending" is checked at the API (`kind: "UPDATE"`, `status: "PENDING"`, the live row's `livePage.openUpdate`); the link and labels are FE-01.
