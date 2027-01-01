---
id: FE-01
story: S06.5
layer: fe
status: done # todo | doing | done
depends_on: []
covers: [AC4, AC5]
updated: 2026-12-14
---

# FE-01 Photo field focus and single announcement

**Goal:** a keyboard user keeps focus on "Change photo" through a refused upload, and a missing photo is announced once (S04.4 F1, F2). **Contract:** [story.md](../story.md#api-contract)

## Files

- change `apps/web/src/components/safety-page-form/PhotoField.tsx`, `PhotoField.test.tsx`
- change `apps/web/src/pages/new-safety-page/NewSafetyPagePage.test.tsx`, `apps/web/src/pages/edit-safety-page/EditSafetyPagePage.test.tsx` (the three forms)
- create or change one e2e step in `e2e/tests/safety-page.spec.ts` (keyboard "Change photo" with a refused file on the new-page form)

## Constraints

- F1: "Change photo" is not `disabled` while uploading; it is `aria-disabled="true"` and ignores presses, so it keeps the focus; the file input may stay disabled.
- F2: only the field's own messages (too large, wrong type, upload failure) go through its `aria-live` region; the form's error for `photoId` (client "Upload a photo" or a server `fields: photoId`) is shown with the same `<id>-error` id outside the live region, so the error summary's `alert` is the only announcement. The S04.4 ids and descriptions stay as they are.
- Component tests titled `S06.5 AC4` and `S06.5 AC5` for all three forms: focus on "Change photo" before, during and after a refused upload and the message in the live region; after a submit without a photo, the text once in the `alert` and the live region empty.
- The e2e step uses the keyboard and Playwright's file chooser, at both widths.
- Schema change: no.

## Out of scope

Other form messages.

## Implementation notes

**Files changed:**

- `apps/web/src/components/safety-page-form/PhotoField.tsx`
- `apps/web/src/components/safety-page-form/PhotoField.test.tsx`
- `apps/web/src/pages/new-safety-page/NewSafetyPagePage.test.tsx`
- `apps/web/src/pages/edit-safety-page/EditSafetyPagePage.test.tsx`
- `e2e/tests/safety-page.spec.ts`

**Differences from the ticket:**

- AC5 on the edit and fix forms uses a server `fields: photoId` refusal (those forms always load with a photo), not a client submit with no photo; the new-page form still covers the empty-photo submit path.
- The e2e AC4 step refuses with a too-large file (client check) rather than a wrong-type upload; component tests cover `aria-disabled` during a gated server refusal. The oversize byte count is inlined in the spec (`e2e` has no `@labsafe/shared` dependency).
