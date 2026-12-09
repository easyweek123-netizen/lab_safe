---
id: S05.4
epic: E05
title: Request deletion of my page
type: feature
status: done # draft | building | in-review | qa | done
covers: [US13]
points: 8
updated: 2026-12-09
---

# S05.4 Request deletion of my page

| **Status** | see `status:` above |
| --- | --- |
| **Story points** | see `points:` above |
| **Epic criteria** | C14, C15, C16 (deletion requests: requesting, a second request, the admin actions), C20 (the request in "My submissions", its confirmation, the request's page, the journey) |
| **Design** | [design.md](../design.md) |
| **UX/UI designs** | none |
| **Dependencies** | S05.3 (delete, `DeletePageConfirmation`), S05.1 (the live row's actions) |

## User story

As the contributor who posted a safety page, I want to ask an admin to remove it when the instrument is gone, so that students stop finding it, while an admin still checks before anything is deleted.

## Acceptance criteria

- **AC1** Given the published "Rotary evaporator" posted by an approved contributor, When they press "Request deletion" in its live row in "My submissions", Then a confirmation appears in place with the heading "Request deletion of Rotary evaporator?", the text "An admin will review your request. The page stays public until an admin deletes it.", and the buttons "Request deletion" and "Cancel"; When they confirm, Then the row shows "Deletion requested" and no "Request deletion", with `status` "Deletion of Rotary evaporator was requested."
  - "Cancel" or Escape closes it, nothing is sent, and the focus returns to "Request deletion". While sent: "Sending…", both buttons disabled.
  - `POST /api/instruments/rotary-evaporator/deletion-request` answers 201 `DeletionRequest { id, status: "PENDING", requestedAt }`; `livePage.deletionRequest` is `{ status: "PENDING", reviewNote: null }`.
  - An admin's own live row has "Delete page" (S05.3) and never "Request deletion".
- **AC2** Given the pending request, When an anonymous visitor opens the page, Then it is unchanged: `GET /api/instruments/rotary-evaporator` is byte for byte the same as before the request, and its photo still loads.
- **AC3** Given the pending request and pending pages and updates, When the admin opens "Pages to review", Then the request is listed marked "Deletion request" with the live version's name, the contributor's name and the date it was requested, in the same oldest-first list, its name linking to `/admin/deletion-requests/<id>`.
  - `GET /api/admin/review-queue` gives it `kind: "DELETION_REQUEST"`; the order is by the date requested or last submitted, then by id.
- **AC4** Given the request, When the admin opens it, Then h1 "Review a deletion request", "Requested by <name> on <date>", the live page exactly as the public sees it with its "Last approved" line, "Delete page", the field "Note for the contributor" and "Reject request".
  - `GET /api/admin/deletion-requests/:id` answers `DeletionRequestReview`; the page comes from `PublishedInstrumentsQuery` (I1).
  - While loading `status` "Loading…"; an unknown or malformed id (no request) "Page not found"; a failure `alert` "Couldn't load this request, try again." with "Retry"; a request no longer pending shows "This request has already been reviewed." and no actions.
- **AC5** Given the request's page, When the admin presses "Reject request" with an empty note, Then it is refused with "Enter a note for the contributor" next to the field; When with a note, Then they see "Pages to review" with `status` "The deletion request for Rotary evaporator was rejected.", the page stays public, and the author's row shows "Deletion request rejected", "Admin's note: <note>" word for word with its line breaks, and "Request deletion" again.
  - `POST /api/admin/deletion-requests/:id/reject` answers 200 `ReviewDecision { status: "REJECTED", slug: null }`; deciding twice 409 `ALREADY_REVIEWED`; a note over 1000 characters 400.
- **AC6** Given a rejected request, When the author requests deletion again, Then it is pending again with no note and back in "Pages to review" at the new date; When the admin presses "Delete page" on it and confirms (S05.3 AC2), Then the page is deleted as in S05.3 AC3 and AC4, the request leaves "Pages to review", and the page with all its rows leaves the author's "My submissions".
  - The same request row is reused (design E05-D4); after deletion `GET /api/admin/deletion-requests/:id` answers 404.
- **AC7** Given a published page, When someone other than its contributor author calls `POST /api/instruments/:slug/deletion-request`, Then it is refused and nothing is stored: anonymous 401; a pending and a rejected account 403; a second approved contributor 403 `FORBIDDEN` "Only the page's author can request its deletion."; an admin, also the page's author, 403 `FORBIDDEN` "Admins delete pages directly."
  - A second request while one is pending 409 `DELETION_ALREADY_REQUESTED` "Deletion has already been requested."; two sent at the same moment: one 201 and one 409.
  - A slug that isn't published 404; over 200 characters 400; a foreign `Origin` 403.
  - A second approved contributor has no row of the page, so no "Request deletion" anywhere.
- **AC8** Given a pending request, When the queue, `GET /api/admin/deletion-requests/:id` or its reject is called by someone who is not an approved admin, Then it is refused, nothing changes and no page content is returned: anonymous 401; a pending account, a rejected account, an approved contributor and the request's author 403.
  - An unknown id 404; a malformed id 400.
- **AC9** Given a page with a pending update, When the author requests deletion, Then it is accepted; and while the request is pending the author can still change the update, and the admin can still approve or reject it.
- **AC10** Given the row's confirmation or the request's page, When sending fails, Then an `alert` explains it and nothing else changes: offline "Couldn't reach LabSafe. Check your connection and try again."; 401 "Your session has ended. Log in again in another tab, then try again here."; 403 and 409 the server's message; 404 "This page no longer exists. It may have been deleted."; anything else "Something went wrong on our side. Try again."
- **AC11** Given a 375 px and a 1280 px wide window, When "My submissions" with each request state, the confirmation and the request's page are shown, Then nothing scrolls sideways; and `pnpm e2e` runs at both widths: the author requests deletion → "Deletion requested" → an anonymous visitor still sees the page → "Deletion request" in the queue → the admin rejects with a note → "Deletion request rejected" with the note → the author requests again → the admin deletes from the request → "Page not found" for the anonymous visitor and the page gone from the author's "My submissions".

## Out of scope

- Withdrawing a request; requests by anyone but the page's contributor author (epic "Out of scope", question 12).
- Notifying the author (PRD §6).

## API contract

Shared changes:

- `errors.ts`: `DELETION_ALREADY_REQUESTED` (409).
- `submissions.ts`: `DELETION_REQUEST_STATUSES = ["PENDING", "REJECTED"]`, `DeletionRequestStatus`; `LivePage` gains `deletionRequest: { status: DeletionRequestStatus, reviewNote: string | null } | null`; `DeletionRequest { id: uuid, status: DeletionRequestStatus, requestedAt: datetime }`.
- `review.ts`: `REVIEW_ITEM_KINDS = ["NEW", "UPDATE", "DELETION_REQUEST"]`, `ReviewItemKind`; `ReviewQueueItem.kind` becomes `ReviewItemKind`; `DeletionRequestIdParam { id: uuid }`; `DeletionRequestReview { id, status: DeletionRequestStatus, requestedAt, requestedBy: ReviewSubmitter, slug, page }`, where `page` is `PublishedSafetyPage.page`.

| Method | Path | Who may call | Request → Response | Errors |
| ------ | ---- | ------------ | ------------------ | ------ |
| POST | /api/instruments/:slug/deletion-request | Contributor; the service allows only the page's author with role contributor | `InstrumentSlugParam` → 201 `DeletionRequest` | 400, 401, 403 (role, origin, `FORBIDDEN`), 404, 409 `DELETION_ALREADY_REQUESTED` |
| GET | /api/submissions/mine | Contributor | `livePage.deletionRequest` on the live row | 401, 403 |
| GET | /api/admin/review-queue | Admin | items of kind `DELETION_REQUEST` | as E04 |
| GET | /api/admin/deletion-requests/:id | Admin | `DeletionRequestIdParam` → 200 `DeletionRequestReview` | 400, 401, 403, 404 |
| POST | /api/admin/deletion-requests/:id/reject | Admin | `DeletionRequestIdParam`, `RejectSubmissionRequest` → 200 `ReviewDecision` | 400, 401, 403 (role or origin), 404, 409 `ALREADY_REVIEWED` |

## UI states

| Route | Loading | Empty | Error | Success |
| ----- | ------- | ----- | ----- | ------- |
| `/contribute` (contributor's live row) | "Sending…", buttons disabled | — | the AC10 `alert`s in the confirmation | "Deletion requested"; rejected: "Deletion request rejected", the note, "Request deletion" |
| `/admin/review` | as E04 | as E04 | as E04 | rows "Deletion request" with "Requested by" and "Requested"; the reject and delete confirmations |
| `/admin/deletion-requests/:id` (new) | `status` "Loading…"; "Rejecting…" | — | "Page not found", also when a refresh answers 404 (the page was deleted); `alert` + "Retry"; the AC10 `alert`s; "This request has already been reviewed." | h1 "Review a deletion request", the live page, "Delete page", note and "Reject request" |

## Approach

- **API:** entity `deletion-request.entity.ts` in `instruments/`; the author's route in `SubmissionsModule` (`deletion-requests.controller.ts`, `deletion-requests.service.ts`) under the instrument lock; the admin's routes in `ReviewModule` (`admin-deletion-requests.controller.ts`, `deletion-requests-review.service.ts`), reject as one conditional `UPDATE … RETURNING` (pattern `ReviewService.reject`). `ReviewService.queue` merges the two pending lists by date, then id. The FK `ON DELETE CASCADE` removes the request with its instrument, so S05.3's delete needs no change.
- **Web:** `useRequestDeletion` in `src/api/submissions.ts`; the request states in `LivePageActions.tsx`; `ReviewQueueRow` links by kind; a new `src/pages/admin-deletion-request/` page with `DeletePageConfirmation` and a reject form following `DecisionPanel`.
- **e2e:** `e2e/tests/deletion-request.spec.ts`.

## Tickets

1. [BE-01 Contract, the deletion requests table and My submissions](be/BE-01-contract-deletion-requests.md)
2. [BE-02 Request deletion](be/BE-02-request-deletion.md)
3. [BE-03 Deletion requests for admins](be/BE-03-admin-deletion-requests.md)
4. [FE-01 Request deletion in My submissions](fe/FE-01-request-deletion-row.md)
5. [FE-02 The deletion request in Pages to review](fe/FE-02-deletion-request-page.md)
6. [FE-03 Deletion-request journey](fe/FE-03-deletion-request-journey.md)

## Known gaps

- F2 [minor][be]: `apps/api/src/modules/instruments/instrument.entity.ts:51` — the comment on `Instrument.publishedRevision` still says it only declares the key; the review queue now joins the live name through it (read-only).

## Verification

**GREEN** · 2026-11-27

- Architect review: round 1 CHANGES (F1 major, F2 minor); round 2 APPROVE with F1 fixed and F2 a minor known gap ([review.md](review.md)).
- `pnpm verify` exit 0: shared 214, API unit 141, web 508, integration 546, docs-check OK (150 docs). `pnpm e2e` 92 passed (FE-03, before F1; F1 changed only the delete's failure texts on the request's page).
- Each of AC1–AC11 has a passing `S05.4 AC<n>` test:
  - `apps/api/test/request-deletion.int.test.ts`: AC1, AC2, AC6, AC7, AC9.
  - `apps/api/test/admin-deletion-requests.int.test.ts`: AC4, AC5, AC6, AC8.
  - `apps/api/test/review-queue.int.test.ts`: AC3.
  - `apps/api/test/submissions.int.test.ts`: AC1, AC5.
  - `apps/api/test/deletion-requests-table.int.test.ts`: AC6.
  - `packages/shared/src/schemas/submissions.test.ts` and `review.test.ts`: AC1, AC3–AC5, AC7, AC8.
  - `apps/web/src/pages/contribute/MySubmissions.test.tsx`: AC1, AC5, AC7, AC10.
  - `apps/web/src/pages/admin-review/ReviewQueuePage.test.tsx`: AC3, AC5.
  - `apps/web/src/pages/admin-deletion-request/DeletionRequestPage.test.tsx`: AC4–AC6, and AC10 for both the reject and the delete.
  - `e2e/tests/deletion-request.spec.ts`: AC11 with AC2, at both widths.

## Changes

- 2026-11-26 · New story for the user's answer 3 ("If contributor delete, request goes to admin"); replaces the old S05.4 "No lost note, no stale preview", whose AC1–AC3 the user's answer 7 made obsolete and whose AC4 moved to S05.2 AC10.
- 2026-12-09 · `/complete-epic`: "UI states" adds "Page not found" on a 404 refresh of the request's page and the "Requested by" / "Requested" wording of its queue row, as built by FE-02. No acceptance criterion changed.
