---
id: S05.3
epic: E05
title: Delete a published page
type: feature
status: done # draft | building | in-review | qa | done
covers: [US13]
points: 5
updated: 2026-12-09
---

# S05.3 Delete a published page

| **Status** | see `status:` above |
| --- | --- |
| **Story points** | see `points:` above |
| **Epic criteria** | C12, C13, C16 (delete; no "Delete page" for contributors), C20 (delete confirmation, delete journey) |
| **Design** | [design.md](../design.md) |
| **UX/UI designs** | none |
| **Dependencies** | S05.1 (a page with a pending update to delete; the live row's actions) |

## User story

As an admin, I want to delete the safety page of an instrument the lab no longer has, so that students can't find or follow outdated safety instructions anywhere.

## Acceptance criteria

- **AC1** Given the published "Rotary evaporator", When an approved admin opens `/instruments/rotary-evaporator`, Then the end of the page has the button "Delete page"; When an approved contributor (also the page's author), an anonymous visitor, a pending account or a rejected account opens it, Then there is no "Delete page".
  - The page decides from `GET /api/auth/me`; while it loads or if it fails, there is no button, and the page itself is unchanged.
  - An admin's own live row in "My submissions" also has "Delete page"; a contributor's live row never has it.
  - The at-a-glance first screen at 375 px is the same as in E04.
- **AC2** Given "Delete page", When the admin presses it, Then a confirmation appears in place with the heading "Delete Rotary evaporator?", the text "Students will no longer find this page. Its photos and any update or deletion request waiting for review are removed too. This can't be undone.", and the buttons "Delete page" and "Cancel"; When they press "Cancel", Then the confirmation closes, nothing is sent and the focus returns to "Delete page".
  - Opening the confirmation moves the focus to its heading; Escape does the same as "Cancel".
- **AC3** Given the confirmation, When the admin confirms, Then the page is deleted and the admin sees "Pages to review" with `status` "Rotary evaporator was deleted.", from the public page and from "My submissions" alike.
  - While sent: "Deleting…", both buttons disabled.
  - `DELETE /api/admin/instruments/rotary-evaporator` answers 200 `DeletedInstrument { slug, name }` with the live version's name. In one transaction the instrument, every revision of it (approved, pending, rejected) with their hazard and PPE rows, and the photos those revisions showed are gone; a photo that another instrument's revision also shows stays.
- **AC4** Given the deleted page that had a pending update, When anyone asks for it, Then everything answers "not found": `/instruments/rotary-evaporator` shows "Page not found"; `GET /api/instruments/rotary-evaporator`, the live photo, an older approved photo and the pending update's photo answer 404 to an anonymous visitor and to everyone else (M3).
  - The update is gone from "Pages to review" and from its author's "My submissions"; `GET /api/submissions/:id` answers 404 to its author and to admins.
- **AC5** Given the pending update of a deleted page, When an admin previews, approves or rejects it, or its author changes or resubmits it, Then it is refused with 404 and nothing is published; this also holds for an admin who opened the preview before the deletion.
  - In the browser that preview's "Approve" or "Reject" shows the `alert` "This page no longer exists. It may have been deleted." with "Back to pages to review"; the author's open form shows the same text on saving and keeps everything typed.
  - A delete and an approval of its update at the same moment: either the approval comes first and the delete removes the page, or the delete comes first and the approval is 404; never a published page after a delete that answered 200, and no 500.
- **AC6** Given a published page, When `DELETE /api/admin/instruments/:slug` is called by someone who is not an approved admin, Then it is refused and nothing is deleted: anonymous 401; a pending account, a rejected account, an approved contributor and the page's contributor author 403.
  - A slug that isn't published (unknown, or a pending or rejected new page) 404; already deleted 404; over 200 characters 400; a foreign `Origin` 403.
- **AC7** Given the confirmation, When deleting fails, Then the confirmation stays open with an `alert` and the page stays: offline "Couldn't reach LabSafe. Check your connection and try again."; 404 "This page has already been deleted." with "Back to pages to review"; 401 "Your session has ended. Log in again in another tab, then try again here."; 403 "Only admins can delete pages."; anything else "Something went wrong on our side. Try again."
- **AC8** Given the deleted "Rotary evaporator", When a contributor later submits a new page with the same name and it is approved, Then it is public at `/instruments/rotary-evaporator` and shows only its own content and photo.
- **AC9** Given a 375 px and a 1280 px wide window, When the page with "Delete page" and the confirmation are shown, Then nothing scrolls sideways; and `pnpm e2e` runs at both widths: a published page with a pending update → the admin deletes it from the public page (Cancel first, then confirm) → the confirmation → an anonymous visitor gets "Page not found" at the address, and 404 for the live photo and the update's photo → the update is gone from "Pages to review" and from its author's "My submissions"; and an admin deletes their own page from its row in "My submissions".

## Out of scope

- Deleting a page that was never published; restoring; a list of deleted or of all published pages (epic "Out of scope").
- "Delete page" on a deletion request (S05.4); in search result rows (E06).
- Search and the assistant (E06, E07); with the rows gone they have nothing to leave out.

## API contract

Shared changes:

- `instruments.ts`: `DeletedInstrument { slug: string, name: string }`.

| Method | Path | Who may call | Request → Response | Errors |
| ------ | ---- | ------------ | ------------------ | ------ |
| DELETE | /api/admin/instruments/:slug | Admin | `InstrumentSlugParam` → 200 `DeletedInstrument` | 400, 401, 403 (role or origin), 404 |

## UI states

| Route | Loading | Empty | Error | Success |
| ----- | ------- | ----- | ----- | ------- |
| `/instruments/:slug` (admin) | no button until `me` answers; "Deleting…", buttons disabled | — | the AC7 `alert`s in the confirmation | → `/admin/review` with "<name> was deleted." |
| `/contribute` (admin's live row) | as above | — | as above | as above |
| `/admin/review/:id` | as E04 | — | a 404 decision: "This page no longer exists. It may have been deleted." + "Back to pages to review" | as E04 |
| `/contribute/submissions/:id` | as before | — | a 404 save: "This page no longer exists. It may have been deleted.", values kept | as before |
| `/contribute/suggest-update/:slug` | as before | — | a 404 submit (the page was deleted after the form loaded): "This page no longer exists. It may have been deleted.", values kept | as before |

## Approach

- **API:** `admin-instruments.controller.ts` (`@Admin()`, `@Controller('admin/instruments')`) and `instrument-deletion.service.ts` in `ReviewModule`, with `Photo` in its `forFeature`. One transaction in the lock order of E05-D6; photos deleted only when no remaining revision shows them.
- **Web:** `apiSend` accepts `DELETE` (still JSON, so the origin check passes); `useDeleteInstrument` removes the page's queries and invalidates the queue and "My submissions"; `DeletePageConfirmation` in `src/components/`, used by `SafetyPagePage` and `LivePageActions` (and S05.4). `decision-messages.ts` and `failure-messages.ts` gain the 404 text.
- **e2e:** `e2e/tests/delete-page.spec.ts`.

## Tickets

1. [BE-01 Delete a page](be/BE-01-delete-page.md)
2. [FE-01 The delete confirmation](fe/FE-01-delete-confirmation.md)
3. [FE-02 Deleted while open, and the delete journey](fe/FE-02-deleted-while-open.md)

## Known gaps

- F1 [minor][be]: `instrument-deletion.service.ts:80` with `photos.service.ts:103` — a delete racing the author's save of another page that uses a photo the deleted page showed can fail one transaction with a 500 on the photo foreign key. Not reachable from the browser; data stays whole. Fix in `review.md`.
- ~~F2 [minor][fe]: `apps/web/CLAUDE.md:20` — the `/admin/review` row doesn't mention S05.3's "<name> was deleted." message~~ → fixed at `/complete-epic`.
- B1 [minor][fe]: after a successful delete, the console logs a 404 for `GET /api/instruments/<slug>` (a refetch of the removed page); no visible effect.
- B2 [minor][fe]: Escape closes the delete confirmation only while focus is inside it.

## Verification

**GREEN** · 2026-11-26

- Architect review round 1: APPROVE, no blocker or major ([review.md](review.md)); F1 and F2 are minor.
- `pnpm verify` exit 0: shared 195, API unit 141, web 459, integration 497, docs-check OK (147 docs). `pnpm e2e` 90 passed (FE-02).
- Each AC1–AC9 has a passing `S05.3 AC<n>` test: `apps/api/test/delete-page.int.test.ts` (AC3–AC6, AC8), `packages/shared/src/schemas/instruments.test.ts` (AC3), `apps/web/src/components/DeletePageConfirmation.test.tsx` (AC2, AC3, AC7), `SafetyPagePage.test.tsx` and `MySubmissions.test.tsx` (AC1–AC3, AC7), `ReviewSubmissionPage.test.tsx`, `EditSafetyPagePage.test.tsx`, `failure-messages.test.ts` (AC5), `client.test.ts` (AC3), `e2e/tests/delete-page.spec.ts` (AC9 with AC1–AC5, at both widths).

## Changes

- 2026-11-26 · Revised for the user's answers: "Delete page" also in an admin's own live row (AC1, AC3, AC9); the confirmation text names deletion requests (AC2); the transaction also removes the deletion request once S05.4 adds it; depends on S05.1 instead of S05.2.
- 2026-12-09 · `/complete-epic`: "UI states" adds the suggest form's 404 text, as built by FE-02 (`submitFailureMessage` maps every 404) and accepted in review round 1. No acceptance criterion changed.
