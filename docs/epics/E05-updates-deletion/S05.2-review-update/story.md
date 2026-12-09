---
id: S05.2
epic: E05
title: Review an update next to the live version
type: feature
status: done # draft | building | in-review | qa | done
covers: [US8, R6]
points: 5
updated: 2026-12-09
---

# S05.2 Review an update next to the live version

| **Status** | see `status:` above |
| --- | --- |
| **Story points** | see `points:` above |
| **Epic criteria** | C3 (while rejected), C6, C7, C8, C9, C10, C11, C16 (admin actions on updates), C17 (rejected update), C18, C19 (the new photo), C20 (preview with the live version, update journey) |
| **Design** | [design.md](../design.md) |
| **UX/UI designs** | none |
| **Dependencies** | S05.1 (updates exist, the "Update" mark, the live row, the photo helper) |

## User story

As an admin, I want to see a suggested update next to the live page and approve or reject it, so that students get the improved page at the same address only once I have checked it.

## Acceptance criteria

- **AC1** Given a pending update and pending new pages, When the admin opens "Pages to review", Then the update is listed marked "Update" with the contributor's name and the date it was submitted, in the same oldest-first list, and the new pages stay marked "New".
  - `GET /api/admin/review-queue` orders by the date last submitted for review, then by id; a resubmitted update moves to its resubmission date.
- **AC2** Given the pending update, When the admin opens it, Then h1 "Review an update", "Submitted by <name> on <date>", the decision panel, and the update exactly as the public page will show it; When they press "Show the live version", Then the live page appears next to it, and "Hide the live version" removes it.
  - `GET /api/admin/submissions/:id` answers `liveSlug: "rotary-evaporator"` for an update and `null` for a new page; a new page's preview keeps h1 "Review a new page" and has no such button.
  - The two are `section`s labelled "Update" and "Live version"; side by side from 1024 px, one under the other below. Both show their Safe operation text and photo; the live one ends with its "Last approved" line.
  - The live version loads from `GET /api/instruments/:slug`: `status` "Loading the live version…"; on failure `alert` "Couldn't load the live version, try again." with "Retry"; on 404 "The live version is no longer available."
- **AC3** Given the update's preview, When the admin rejects it with an empty note, Then it is refused as in S04.3 AC2; When with a note, Then the confirmation shows and the row leaves the list; the author's "My submissions" shows the update with "Update", "Status: Rejected" and the note word for word; and the public answer of the page is byte for byte unchanged.
- **AC4** Given the author's rejected update, When they press "Suggest an update" on the page's live row or open the update's row, Then the fix form with the note above it and "Resubmit for review"; When they resubmit, Then it is "Pending" again and back in "Pages to review" with the new date; the public page stays unchanged throughout.
  - `livePage.openUpdate` is `{ id, status: "REJECTED" }`; no new copy can be started (S05.1 AC6).
- **AC5** Given the author has the edit form of their pending update open, When an admin rejects it with a note and the author then presses "Save changes" without reloading, Then the update is pending again with the author's changes, no note, back in "Pages to review", and the admin who opens it sees those changes; the same holds for a pending new page.
  - The author sees the save confirmation of S03.2; "My submissions" shows "Status: Pending".
  - This is E04's resubmission on `PUT` (design "Data models", answer 7), proven for both kinds.
- **AC6** Given the update while it is rejected, When an anonymous visitor asks for the page, Then the old version shows and the update's new text and photo are nowhere public (M3); and the rejected update and its photo answer 404 to an anonymous visitor, a pending account, a rejected account and a second approved contributor, while its author reads and resubmits it and an admin reads it but can't change it.
- **AC7** Given the update's preview, When the admin approves it, Then the confirmation links to the public page; at `/instruments/rotary-evaporator` an anonymous visitor sees the new Safe operation text, the new photo and "Last approved <today> by <the admin's name>"; the old photo answers 404 to the public.
  - The old photo still answers 200 to its owner and to admins.
  - The author's "My submissions" shows the update "Approved" linking to the public page, with no way to edit it; its `PUT` answers 409 `ALREADY_REVIEWED`.
  - The update's row is now the live row: `livePage.openUpdate` is null, and "Suggest an update" starts a new copy.
  - The admin's browser shows the new version when following the link (no cached old page).
- **AC8** Given an update that renames the instrument to "Rotary evaporator R-300", When it is approved, Then `/instruments/rotary-evaporator` shows "Rotary evaporator R-300", the approval's `slug` is `rotary-evaporator`, the author's live row shows the new name, and `/instruments/rotary-evaporator-r-300` is "Page not found".
- **AC9** Given a pending update, When the queue, the preview, approve or reject is called by someone who is not an approved admin, Then it is refused, nothing changes and no page content is returned: anonymous 401; a pending account, a rejected account, an approved contributor and the update's author 403.
  - The E04 refusals apply unchanged to updates: deciding twice 409 `ALREADY_REVIEWED`; approving after the author's change 409 `SUBMISSION_CHANGED`.
- **AC10** Given the admin was refused with "This page changed since you opened it. Review it again.", When they go offline and press "Reload the page", Then the old preview and the decision buttons are gone and the `alert` says "Couldn't load the current version of this page. Check your connection and try again." with "Try again"; When they are back online and press "Try again", Then the changed page shows with its new version, and "Approve" publishes it (S04.2 F3).
  - While reloading: `status` "Loading…". The old preview is never shown as the current one after a failed reload.
- **AC11** Given a 375 px and a 1280 px wide window, When the preview with the live version is shown, Then nothing scrolls sideways and both versions can be read; and `pnpm e2e` runs at both widths: an update (S05.1 helper) → "Update" in the queue (C6) → preview with the live version (C7) → reject with a note → "Rejected" with the note → "Suggest an update" opens the fix form → resubmit (C8) → approve → the anonymous visitor sees the new text, the new photo loaded, today's "Last approved" line, and the old photo "not found" (C10, C19); and the save-after-rejection of AC5 and the reload failure of AC10.

## Out of scope

- Highlighting what changed; a history of versions (epic "Out of scope").
- Deleting (S05.3) and deletion requests (S05.4).

## API contract

Shared changes:

- `review.ts`: `ReviewSubmission` gains `liveSlug: string | null`, the instrument's slug for an `UPDATE`, otherwise null.

| Method | Path | Who may call | Request → Response | Errors |
| ------ | ---- | ------------ | ------------------ | ------ |
| GET | /api/admin/submissions/:id | Admin | → 200 `ReviewSubmission` with `liveSlug` | as E04 |
| GET | /api/admin/review-queue · POST /api/admin/submissions/:id/approve · …/reject | Admin | unchanged, now also for updates | as E04 |
| PUT | /api/submissions/:id | Public* (the approved author) | unchanged | as E04 |

## UI states

| Route | Loading | Empty | Error | Success |
| ----- | ------- | ----- | ----- | ------- |
| `/admin/review` | as E04 | as E04 | as E04 | update rows "Update" |
| `/admin/review/:id` (update) | as E04; live: `status` "Loading the live version…"; reload: `status` "Loading…" | — | as E04; live: `alert` + "Retry", "The live version is no longer available."; the AC10 `alert` + "Try again", no preview and no submitter line (also hidden while reloading) | h1 "Review an update"; "Show the live version" / "Hide the live version"; the two sections |
| `/contribute`, `/contribute/submissions/:id` | as E04 | as E04 | as E04 | update rows Pending, Rejected (note), Approved (link) |

## Approach

- **API:** `toReviewSubmissionResponse` adds `liveSlug` from the instrument joined in `ReviewService.read`. Approve, reject and `PUT` need no change; the new tests prove them for updates.
- **Web:** `ReviewSubmissionPage` picks the h1 by `kind`; a `LiveVersion` component in its folder uses `usePublishedPage`. `useApproveSubmission` also invalidates `publishedPageKey(slug)` on success. A reload state on the page for AC10.
- **e2e:** `e2e/tests/update-journey.spec.ts`, using `context.setOffline` as `network-drop.spec.ts` does.

## Tickets

1. [BE-01 The live slug in the preview](be/BE-01-live-slug.md)
2. [BE-02 Review rules for updates, proven](be/BE-02-update-review-tests.md)
3. [FE-01 Preview with the live version](fe/FE-01-preview-live-version.md)
4. [FE-02 A reload of the preview that fails](fe/FE-02-preview-reload-failure.md)
5. [FE-03 Update journey](fe/FE-03-update-journey.md)

## Known gaps

- F1 [minor][fe]: `apps/web/src/api/review.ts:42` — with `networkMode: 'always'`, TanStack also turns off `refetchOnReconnect`, so a preview that failed offline doesn't load by itself when the connection returns (Retry is needed), and a loaded preview isn't refreshed on reconnect.

## Verification

**GREEN** · 2026-11-26

- Architect review round 1: APPROVE ([review.md](review.md)); one minor finding (F1, reconnect refresh of the preview).
- `pnpm verify` exit 0: shared 193, API unit 141, web 427, integration 478, docs-check OK.
- `pnpm e2e` 86 passed (FE-03), with `update-journey.spec.ts` at 375 px and 1280 px.
- Every AC1–AC11 has a passing test titled `S05.2 AC<n>`; AC9's refused roles each have one.

## Changes

- 2026-11-26 · Rewritten for the user's answers: old AC5 (another contributor's update after a rejection, R6 on resubmission) removed; AC4 opens the rejected update from the live row; new AC5 (a save after a rejection reaches the admin, C9); AC10 (the failed reload, from the old S05.4) added; AC9 no longer names a separate "original author", who is now always the update's author.
- 2026-12-09 · `/complete-epic`: "UI states" says the submitter line is hidden while reloading and after a failed reload, as built by FE-02 and accepted in review round 1. No acceptance criterion changed.
