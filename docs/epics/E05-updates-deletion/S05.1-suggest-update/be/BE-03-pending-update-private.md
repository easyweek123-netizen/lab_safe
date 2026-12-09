---
id: BE-03
story: S05.1
layer: be
status: done # todo | doing | done
depends_on: [BE-02]
covers: [AC5, AC8, AC9]
updated: 2026-11-26
---

# BE-03 A pending update stays private

**Goal:** prove that a pending update is invisible to the public and to other accounts, and that its author can keep changing it while an admin always reviews the latest version. **Contract:** [story.md](../story.md#api-contract)

## Files

- create `apps/api/test/pending-update.int.test.ts`
- change `apps/api/src/modules/submissions/submissions.service.ts` only if a test shows a rule broken (record it in the notes)

## Constraints

- No new route: the existing `GET`/`PUT /submissions/:id`, `GET /instruments/:slug`, `GET /photos/:id`, the admin preview and approve already apply to an `UPDATE` revision (design "Data models"). Each test calls the server directly with Supertest.
- Tests titled `S05.1 AC<n>`:
  - AC5: the author's `PUT` keeps the update `PENDING` with `version` + 1 and `livePage.openUpdate` unchanged; `GET /admin/submissions/:id` then shows the latest text; approve with the earlier `version` is 409 `SUBMISSION_CHANGED`, nothing published.
  - AC8: as an anonymous visitor, the public body is identical before and after the update, holds none of its new text, and the new photo is 404; the same 404 for a pending, a rejected and a second contributor's session; 200 for the author and an admin.
  - AC9: the `GET` and `PUT` matrix of the story, with the unknown-id body for every 404 and nothing changed.
- Schema change: no.

## Out of scope

Rejected updates (S05.2).

## Implementation notes

**Files changed:**

- apps/api/test/pending-update.int.test.ts

**Differences from the ticket:**

- No service change: every test passed on its first run, so no rule was broken. The existing `GET`/`PUT /submissions/:id`, `GET /photos/:id`, `GET /instruments/:slug`, the admin preview and approve already treat an `UPDATE` revision as the ticket says.
- AC8 also checks that the public body does not contain the new photo's id and that the live photo still answers 200 to an anonymous visitor; for the pending, rejected and second contributor's sessions the public page holds none of the new text either.
- AC5's approval refusal also checks that no row changed and the public body is unchanged ("nothing published").
