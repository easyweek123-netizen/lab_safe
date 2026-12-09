---
id: FE-02
story: S05.3
layer: fe
status: done # todo | doing | done
depends_on: [FE-01]
covers: [AC4, AC5, AC9]
updated: 2026-11-26
---

# FE-02 Deleted while open, and the delete journey

**Goal:** an admin's preview or an author's form that outlives its page says the page no longer exists, and the delete journey runs at both widths. **Contract:** [story.md](../story.md#api-contract)

## Files

- change `apps/web/src/pages/admin-review-submission/decision-messages.ts`, `ReviewSubmissionPage.test.tsx`
- change `apps/web/src/components/safety-page-form/failure-messages.ts`, `failure-messages.test.ts`
- change `apps/web/src/pages/edit-safety-page/EditSafetyPagePage.test.tsx`
- create `e2e/tests/delete-page.spec.ts`
- change `apps/web/CLAUDE.md` (page list: `/admin/review/:id`, `/contribute/submissions/:id`)

## Constraints

- A 404 on approve or reject shows the AC5 `alert` with "Back to pages to review"; a 404 on save shows the AC5 text and keeps every value.
- The e2e journey of AC9 with unique names and the S05.1 helpers; the anonymous checks in a fresh context with the project's viewport; a no-sideways-scroll check with the confirmation open.
- Tests titled `S05.3 AC<n>`.
- Schema change: no.

## Out of scope

Deletion requests (S05.4).

## Implementation notes

**Files changed:**

- apps/web/src/components/safety-page-form/failure-messages.ts
- apps/web/src/components/safety-page-form/failure-messages.test.ts
- apps/web/src/pages/admin-review-submission/decision-messages.ts
- apps/web/src/pages/admin-review-submission/ReviewSubmissionPage.test.tsx
- apps/web/src/pages/edit-safety-page/EditSafetyPagePage.test.tsx
- e2e/tests/delete-page.spec.ts
- apps/web/CLAUDE.md

**Differences from the ticket:**

- The text is one constant, `PAGE_DELETED_MESSAGE` in `failure-messages.ts`; `decision-messages.ts` imports it, so the form and the preview always say the same.
- `submitFailureMessage` maps every 404 to it, so the suggest-update form (`POST /api/instruments/:slug/updates` on a page deleted meanwhile) and the new-page form share the text too; neither page is in this ticket's file list, and no existing test expected another text for a 404 there.
- The e2e journey also checks, in the browser, the AC5 refusals (an admin's preview opened before the deletion, and the author's open edit form of the update) and that the page's contributor author sees no "Delete page" on the public page (AC1). The own-row test promotes an API contributor to admin with `changeRoleAsSetupAdmin` and demotes them in `finally` (pattern `admin-roles.spec.ts`).
- The last "Pages to review" check accepts the empty list ("No pages waiting for review."), because on a fresh database the deleted update may have been the only pending page.
