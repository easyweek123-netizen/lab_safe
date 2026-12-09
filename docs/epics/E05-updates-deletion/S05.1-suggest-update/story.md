---
id: S05.1
epic: E05
title: Suggest an update to my published page
type: feature
status: done # draft | building | in-review | qa | done
covers: [US8, R6]
points: 8
updated: 2026-11-26
---

# S05.1 Suggest an update to my published page

| **Status** | see `status:` above |
| --- | --- |
| **Story points** | see `points:` above |
| **Epic criteria** | C1, C2, C3 (while pending), C4, C5, C16 (suggesting), C17 (pending update), C19 (the photo check), C20 (My submissions rows, suggest page) |
| **Design** | [design.md](../design.md) |
| **UX/UI designs** | none |
| **Dependencies** | none (E04 publishing exists) |

## User story

As the contributor who posted a safety page, I want to suggest an update to it starting from what students see now, and keep improving it until an admin reviews it, so that a mistake gets fixed without students ever seeing an unchecked version.

## Acceptance criteria

- **AC1** Given the published "Rotary evaporator" posted by an approved contributor, When they open `/contribute`, Then the row of the version students see has the link "Suggest an update" to `/contribute/suggest-update/rotary-evaporator`; every row of an update is marked "Update".
  - `GET /api/submissions/mine` sets `livePage` only on the row whose revision `published_revision_id` points to; older approved rows of the same page have `livePage: null` and no action.
  - The same holds for an admin who posted a page.
  - A second approved contributor and an admin who didn't post the page have no row of it, so no "Suggest an update" anywhere; the public page has none either (an anonymous, pending and rejected visitor included).
- **AC2** Given the author, When they follow "Suggest an update", Then h1 "Suggest an update", the safety page form filled in with every field of the live version, its photo shown, and the button "Submit for review".
  - Filled from `GET /api/instruments/:slug` (`page.content`), once; a background refresh never resets it.
- **AC3** Given the filled form, When the author changes the Safe operation text and the photo and presses "Submit for review", Then the update is stored as pending and they see `/contribute` with `status` "Your update of Rotary evaporator was submitted and is waiting for review."
  - While sent: "Submitting…", disabled.
  - `POST /api/instruments/rotary-evaporator/updates` answers 201 `Submission` with `kind: "UPDATE"`, `status: "PENDING"`, the author as `submittedBy`, `slug: null`; the new revision belongs to the same instrument, whose `slug` and `published_revision_id` are unchanged.
  - "My submissions" lists "Rotary evaporator" with "Update" and "Status: Pending", linking to `/contribute/submissions/<id>`.
  - Keeping the live photo is accepted.
- **AC4** Given the form, When a required field is cleared or any rule of S03.1 AC9–AC13 is broken, Then it is refused with the same error summary and field messages as on the new-page form, and nothing is stored.
  - Sent straight to the server: 400 `VALIDATION_FAILED` naming the fields; a photo that isn't the caller's own upload and an unknown lab room answer 400 on `photoId` and `labRoomId` together.
- **AC5** Given the author's pending update, When they press "Suggest an update" on the live row again, Then they get the edit form of that update, not a new copy; When they change the Safe operation text and press "Save changes", Then it is saved, still pending, with `version` + 1; an admin who then opens it from "Pages to review" sees the latest text; an admin who had opened the preview before the change is refused when approving with "This page changed since you opened it. Review it again."
  - `livePage.openUpdate` is `{ id, status: "PENDING" }`, and the link goes to `/contribute/submissions/<id>`.
  - Opening `/contribute/suggest-update/rotary-evaporator` directly shows "This page already has an update in progress." with the link "Open your update" and no form.
- **AC6** Given a page with an open update, When a second `POST /api/instruments/:slug/updates` reaches the server, Then it is refused with 409 `UPDATE_IN_PROGRESS` and nothing is stored.
  - Pending: "An update is awaiting review."; rejected: "An update of this page was rejected. Fix it from My submissions."
  - A suggest form already open (a second tab) shows the message in its `alert` and keeps everything typed.
  - Two updates sent at the same moment: exactly one 201 and one 409, one open update in the database. The database itself refuses a second open update of one instrument.
- **AC7** Given a published page, When someone other than its author calls `POST /api/instruments/:slug/updates`, Then it is refused and nothing is stored: anonymous 401; a pending and a rejected account 403; a second approved contributor and an admin who didn't post the page 403 `FORBIDDEN` "Only the page's author can suggest an update."
  - A slug that isn't published (unknown, or a pending new page's name) 404; over 200 characters 400; a foreign `Origin` 403.
  - A non-author who opens `/contribute/suggest-update/<slug>` sees "Only the page's author can suggest an update." and no form.
- **AC8** Given the pending update with new Safe operation text and a new photo, When an anonymous visitor asks for the page, Then `/instruments/rotary-evaporator` shows the old Safe operation text, the old photo and the old "Last approved" line; the new text is nowhere in `GET /api/instruments/rotary-evaporator`, whose body is byte for byte the same as before; the new photo's address answers 404 (M3).
  - The new photo answers 404 also to a pending account, a rejected account and a second approved contributor; the author and admins 200.
- **AC9** Given someone else's pending update, When it or its photo is read, or a change is sent, Then only its author and admins can read it, and only its author can change it.
  - `GET /api/submissions/:id`: author and admin 200; anonymous, pending, rejected and a second contributor 404 with the body of an unknown id.
  - `PUT /api/submissions/:id`: author 200; everyone else, admins included, 404, nothing changed.
- **AC10** Given `/contribute/suggest-update/:slug`, When it loads, Then `status` "Loading…"; When the slug isn't published or is malformed, Then "Page not found"; When loading fails, Then `alert` "Couldn't load this page, try again." with "Retry"; When submitting fails (offline, 401, 403, 500), Then the form's failure messages of S03.1 AC17 appear and everything typed stays.
  - An anonymous visitor gets the log-in redirect, a pending or rejected account the notice (the gate).
- **AC11** Given a 375 px and a 1280 px wide window, When "My submissions" with its row actions and the suggest page are shown, Then nothing scrolls sideways; and `pnpm e2e` runs at both widths: the author opens "Suggest an update" → the form holds the live text and photo → changes the Safe operation text and photo → "Update", "Pending" → an anonymous visitor sees the old text and old photo, and the new photo's address is "not found" → "Suggest an update" again opens the pending update.
  - Every browser test that checks a public page's photo fails if the image did not load (`naturalWidth > 0`), the existing E04 specs included (C19, S04.1 F2).

## Out of scope

- Reviewing, rejecting and approving updates, and the live version in the preview (S05.2).
- Deleting (S05.3) and requesting deletion (S05.4).
- Saving an update without submitting it, withdrawing it, highlighting changes (epic "Out of scope").

## API contract

Shared changes:

- `errors.ts`: `UPDATE_IN_PROGRESS` (409).
- `submissions.ts`: `SubmissionSummary` gains `kind: RevisionKind` and `livePage: LivePage | null`; `LivePage { openUpdate: { id: uuid, status: "PENDING" | "REJECTED" } | null }`, set only on the row of the published revision.

| Method | Path | Who may call | Request → Response | Errors |
| ------ | ---- | ------------ | ------------------ | ------ |
| POST | /api/instruments/:slug/updates | Contributor; the service allows only the page's author | `InstrumentSlugParam`, `SafetyPageContent` → 201 `Submission` (`kind: "UPDATE"`, `status: "PENDING"`) | 400 `VALIDATION_FAILED`, 401, 403 (role, origin, `FORBIDDEN` not the author), 404, 409 `UPDATE_IN_PROGRESS` |
| GET | /api/submissions/mine | Contributor | `MySubmissions` with `kind` and `livePage` | 401, 403 |
| GET · PUT | /api/submissions/:id | Public* | unchanged (E03-D4, E04) | unchanged |

## UI states

| Route | Loading | Empty | Error | Success |
| ----- | ------- | ----- | ----- | ------- |
| `/contribute` | as E04 | as E04 | as E04 | "Update" marks; "Suggest an update" on the live row (to the suggest page, or to the open update) |
| `/contribute/suggest-update/:slug` | `status` "Loading…"; "Submitting…", disabled | — | "Page not found"; "Only the page's author can suggest an update."; `alert` + "Retry"; the form's messages, the 409 message | h1 "Suggest an update", filled form; open update: the message and "Open your update"; → `/contribute` with the AC3 confirmation |

## Approach

- **API:** `instrument-updates.controller.ts` in `SubmissionsModule` with `@Contributor()`; `SubmissionsService.suggestUpdate` reuses `contentColumns`, `insertChildRows` and `checkReferences` in one transaction under the instrument lock (design "Data models"). Map the index's 23505 as `isEmailTaken` does in `users.service.ts`. `listMine` builds `livePage` from the same query (E05-D3).
- **Web:** `useSuggestUpdate` in `src/api/instruments.ts`; a new `src/pages/suggest-update/` page following `NewSafetyPagePage` and `EditSafetyPagePage` (filled once, E03-D7), which reads `useMySubmissions` to find the author's live row and `usePublishedPage` for the content; the marks and the action in `MySubmissions.tsx`.
- **e2e:** `e2e/tests/suggest-update.spec.ts` with `apiContributor` and `approveThroughApi`; a shared `expectPhotoLoaded` helper.

## Tickets

1. [BE-01 Contract, the one-open-update index and My submissions](be/BE-01-contract-open-update-index.md)
2. [BE-02 Suggest an update](be/BE-02-suggest-update.md)
3. [BE-03 A pending update stays private](be/BE-03-pending-update-private.md)
4. [FE-01 Updates and the action in My submissions](fe/FE-01-my-submissions-actions.md)
5. [FE-02 The suggest-update page](fe/FE-02-suggest-update-page.md)
6. [FE-03 Suggest journey and photo checks](fe/FE-03-suggest-journey.md)

## Known gaps

- F2 [minor][fe]: no test asserts that the public page has no "Suggest an update" link for anonymous, pending and rejected visitors (`e2e/tests/suggest-update.spec.ts:160`).
- ~~F3 [minor][be]: `apps/api/CLAUDE.md:51` doesn't name the `publishPage` helper in `test/page-helpers.ts`.~~ → fixed at `/complete-epic`.

## Verification

**GREEN** · 2026-11-26 · architect review round 2 APPROVE ([review.md](review.md)): no blocker or major open; minors F2 and F3 open as known gaps. `pnpm verify` exit 0 (shared 188, API unit 141, web 411, integration 448, docs-check OK). `pnpm e2e` 76 passed, with the suggest journey at 1280 px and 375 px. Every AC has a test titled `S05.1 AC<n>`:

- AC1: shared, integration and web.
- AC2: web and e2e.
- AC3: integration, web and e2e.
- AC4: integration and web.
- AC5: integration, web and e2e.
- AC6: shared, unit (the 23505 mapping), integration (the index; two requests at once) and web.
- AC7: integration (every refused role, nothing stored) and web.
- AC8: integration and e2e.
- AC9: integration.
- AC10: web.
- AC11: e2e, with every photo check in the E04 specs on `expectPhotoLoaded` (S04.1 F2 closed).

The migration `AddOneOpenUpdateIndex` matches the entity (schema-builder test) and ran on the development database with the user's approval.

## Changes

- 2026-11-26 · Rewritten for the user's answers: only the author suggests, from their row in "My submissions" (old AC1 and AC6 removed: no action on the public page, no `update-status`, no "awaiting" message for others); an open update can be changed and reopened (AC5); non-authors refused (AC7). Old AC5 merged into AC7. Old BE-03's photo rule dropped (the live photo is the author's own).
