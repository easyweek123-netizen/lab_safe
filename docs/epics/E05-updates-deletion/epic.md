---
id: E05
title: Page updates and deletion
status: done
covers: [US8, US13, R6]
depends_on: [E04]
branch: epic/E05-updates-deletion
updated: 2026-12-09
---

# E05 Page updates and deletion

## Goal

The person who posted a safety page can improve it without a student ever seeing an unapproved version. Students keep the approved page until an admin approves the update, and then see the new version with a new approval date. An admin can remove the page of an instrument that is gone, so it is "not found" everywhere. The page's author can ask an admin to remove it.

## Requirements

| Requirement | In this epic | Roles | The user sees |
| ----------- | ------------ | ----- | ------------- |
| US8 Suggest an update | Only the page's author can suggest an update. "Suggest an update" on the row of their published page in "My submissions" opens the safety page form filled in with the live version. Submitting sends the copy for review. The live version stays public until the copy is approved. Then the copy replaces it at the same address with a new approval date. An update that changes the instrument's name renames the original page. | The page's author (approved contributor or admin) | On each of their published pages in "My submissions", "Suggest an update". The form filled in with the live version and "Submit for review". After submitting, a confirmation, and the update in "My submissions" as "Pending". Students still see the old page. |
| US13 Delete a page | Only a published page can be deleted, and only by an admin, after a confirmation. The page, its photo, any update of it and any deletion request for it are then gone from the public, from "Pages to review" and from "My submissions". The page's author, if a contributor, can't delete it but can request deletion. The request goes to "Pages to review", and the page stays public until an admin deletes it. Search (E06) and the assistant (E07) must leave a deleted page out when they are built. | Admin; the page's author (approved contributor) | Admins: "Delete page" on the public page and in each row of a published page they see. Contributors: "Request deletion" in the row of their own published page. A confirmation step naming the page, with "Cancel". After deleting, a confirmation, and the page's address and photo address answer "Page not found". |
| R6 At most one pending update per page | A page has at most one pending update. While it is pending, its author can keep changing it, and an admin who opens it always sees the latest version. No second update of the page can be started. | The page's author; admin | While an update is pending, "Suggest an update" opens that update instead of a new copy. A second update that reaches the server anyway is refused with "An update is awaiting review." |

This epic also completes what E04 accepted for new pages only (see the PRD acceptance log, E04), as extended by the requirement changes below:

- **US11:** updates appear in "Pages to review" marked "Update", and deletion requests marked "Deletion request".
- **US12:** the preview of an update can show the live version next to it.
- **US9:** "My submissions" lists updates as Pending, Approved or Rejected; a rejected update shows the note and can be fixed and resubmitted. A deletion request shows as "Deletion requested" or "Deletion request rejected" with the note.
- **NFR4:** delete and the deletion request join the refusal tests. The "someone else's draft" tests cover pending and rejected updates and their photos. No one can suggest an update to, or request deletion of, a page someone else posted.
- **R1 and M3:** the leak case "text that exists only in a pending update" is proven for the public page, its server answer and its photo, and a deleted page is "not found". Search (E06) and the assistant (E07) must use the same cases.
- **Two E04 known gaps:** S04.2 F3, because update previews go through the same "changed since you opened it" path, and S04.1 F2, because this epic changes photos on a published page. S04.3 F1 is no longer a gap: the user decided that a save always sends the author's changes to the admin (open question 9).

## Rules

**Suggesting an update (US8)**

- Only the page's **author** can suggest an update. The author is the account that submitted the page's first version, whether a contributor or an admin (open question 1). The server refuses everyone else: an anonymous visitor, a pending account, a rejected account, every other approved contributor, and every admin who didn't post the page. None of them sees "Suggest an update" for that page.
- The author finds "Suggest an update" in the row of each of their published pages in "My submissions" (open question 6).
- The form starts with every field of the live version, including its photo. The same completeness and list rules apply as for a new page (R3, R4, R5).
- An update is submitted for review straight away; there is no saved-but-unsubmitted state (as for new pages in E03).
- If the author already has a pending or rejected update of the page, "Suggest an update" opens it instead of a new copy: the edit form for a pending update, and the fix form with the admin's note above it for a rejected one (open question 3).
- An admin cannot change a page's content directly. An admin who posted a page updates it like any author, and may approve the update themselves (PRD §7).

**One pending update at a time (R6)**

- A page has at most one pending update. While it is pending, the author can keep changing it from "My submissions", under the same checks. An admin who opens the update in "Pages to review" always sees its latest version.
- An admin who opened the preview before the author's change is refused when approving, with "This page changed since you opened it. Review it again." (E04).
- A second update of the same page that reaches the server (for example from a second browser tab) is refused with "An update is awaiting review.", and nothing is stored. If two updates of the same page are submitted at the same moment, exactly one is accepted. The refused form keeps everything typed.
- The public sees no sign of a pending update.

**Saving while a review happens (open question 9)**

- Whenever the author saves the form, the admin gets the saved version to review. This also holds if an admin rejected the page or update while the author had the form open. It is then pending again, back in "Pages to review" with the author's changes, as a resubmission is in E04. This applies to new pages and updates alike.

**Reviewing an update (US11, US12)**

- Updates are in the same "Pages to review" list as new pages and deletion requests, oldest first by the date last submitted for review. Each is marked "Update" (new pages stay "New"), with the contributor and the date.
- The preview of an update shows the update exactly as the public page will show it. From the preview the admin can open the live version and see it next to the update, to compare them. On a phone the two may be one under the other, with no sideways scrolling.
- Rejecting an update needs a note, as for a new page. The live version is not changed by a rejection.
- Approving an update replaces the live version at once. The public page shows the new content, the new photo and "Last approved <date> by <admin's name>".
- An update that changes the instrument's name **renames the original page**. It stays the same page with the new name everywhere it is shown, and no second page is created. It keeps its address (open question 2).
- The E04 refusals apply to updates unchanged: "This page has already been reviewed." and "This page changed since you opened it. Review it again."
- An approved update can no longer be changed from "My submissions".

**Deleting a page (US13)**

- Only a **published** page can be deleted, and only by an approved **admin** (open question 5). A pending or rejected page that was never published is rejected, not deleted. The server refuses everyone else and deletes nothing: an anonymous visitor, a pending account, a rejected account and an approved contributor, also the page's own author. Contributors don't see "Delete page".
- An admin finds "Delete page" on the public page, in the row of each published page they posted in "My submissions", and on a deletion request (open question 6). E06 must add it to each search result row for admins.
- Deleting needs a confirmation that names the page. "Cancel" changes nothing.
- After deletion, the page's address and the photo of every version of it answer "not found" to everyone, and the page, its photos, its updates and its deletion request are not shown anywhere in the app. A pending update of it leaves "Pages to review", and its preview, approve and reject are refused. Its author can no longer change or resubmit it, and it leaves their "My submissions" (open question 4).
- Deleting can't be undone in the app (open question 7). A new page with the same name can be submitted later; it never shows the deleted page's content.

**Requesting deletion (US13)**

- The page's author, if an approved contributor, sees "Request deletion" in the row of their published page in "My submissions" (open question 12). Confirming sends a deletion request. Nothing is deleted: the page stays public and unchanged, with no sign of the request.
- The server refuses a deletion request from anyone who isn't the page's author: an anonymous visitor, a pending account, a rejected account and every other approved contributor. An admin deletes directly instead.
- A page has at most one pending deletion request. While it is pending, the row shows "Deletion requested" instead of "Request deletion", and a second request is refused. A pending update of the page doesn't block a deletion request, and a deletion request doesn't block correcting the update.
- "Pages to review" lists a deletion request marked "Deletion request", with the contributor and the date, in the same oldest-first list. Opening it shows the live page exactly as the public sees it, with "Delete page" (the confirmation above) and "Reject request".
- Rejecting a deletion request needs a note. The page stays public, and the author's row shows "Deletion request rejected" with the note word for word, and "Request deletion" again.
- Deleting the page, from the request or directly, ends the request: the page and all its entries leave the author's "My submissions".

**Nothing leaks (R1, M3)**

- Text, a photo or any other change that exists only in a pending or rejected update never appears on the public page, in its server answer, or at any public photo address. This holds for every visitor who isn't the update's author or an admin.
- Only the photo of the live version is public. After an update with a new photo is approved, the old photo answers "not found" to the public.
- Someone else's pending or rejected update and its photo answer "not found", never "no access", to an anonymous visitor, a pending account, a rejected account and every other approved contributor. An admin can read it but not change or resubmit it.

**The preview (E04 known gap)**

- After "This page changed since you opened it.", if "Reload the page" fails, the admin sees that the page couldn't be loaded, with a way to try again. The old preview is never presented as current (S04.2 F3).

## Scope

- "Suggest an update" in the author's rows in "My submissions"; the form filled in with the live version; submitting for review; opening the author's existing pending or rejected update instead of a new copy.
- The author changing a pending update, and the server refusal of a second pending update (R6).
- Updates in "Pages to review" marked "Update"; the preview with the live version next to it; approving and rejecting updates with the E04 rules; a rename that renames the original page.
- Updates in "My submissions", marked "Update", as Pending (changeable), Approved (linked to the public page) or Rejected (with the note, fix and resubmit).
- "Delete page" for admins on the public page, in their published rows in "My submissions" and on a deletion request, with a confirmation; everything listed under "Deleting a page".
- "Request deletion" for the contributor who posted a page; deletion requests in "Pages to review"; deleting or rejecting them; their state in "My submissions".
- The refusals under Rules, proven by automated tests that call the server directly (NFR4): suggest, change, resubmit, request deletion, approve, reject and delete. Also the anonymous checks for pending, rejected and approved updates, pages with a deletion request, and deleted pages (the E05 part of M3).
- The E04 known gaps S04.2 F3 and S04.1 F2.
- Every new screen and state works at 375 px with no sideways scrolling (NFR2, cross-cutting).

## Out of scope

- Updates or deletion requests from anyone but the page's author; an admin changing a page someone else posted; transferring a page to another author (open question 1).
- Change history, a list of earlier versions, or restoring an old version (CAN DO, OUT in PRD §6).
- Highlighting what changed between the live version and the update; the admin compares the two versions side by side.
- Saving an update as a draft without submitting it; withdrawing your own update, new page or deletion request.
- Deleting a pending or rejected page that was never published (the admin rejects it), restoring a deleted page, and a list of deleted pages.
- A list of all published pages for admins. Until search exists (E06), an admin reaches a page by its address, from the links in "Pages to review" and "My submissions", or from a deletion request. E06 must show "Delete page" in each search result row for admins (open question 6).
- Search and the assistant (E06, E07). This epic only makes their leak cases exist: a pending update of a live page and a deleted page. E06 and E07 must test against both.
- Email or other notifications (PRD §6).
- Other known gaps: S04.4 F1 and F2 (before E06, for NFR3), S04.1 F1 and B1, S04.2 F1, S04.3 B1, the E03 and E02 gaps, and the two acceptance criteria waiting on the user (S03.1 AC17, S03.3 F1). They stay in the brief.

## Acceptance criteria

- [x] **C1** The author of the published "Rotary evaporator", an approved contributor, sees "Suggest an update" in its row in "My submissions". It opens the safety page form filled in with every field of the live version, including its photo. A second approved contributor and an admin who didn't post the page see no "Suggest an update" for it anywhere. The same goes for an anonymous visitor, a pending account and a rejected account.
- [x] **C2** The author changes the Safe operation text and the photo and submits the update. A confirmation appears, and "My submissions" lists "Rotary evaporator" marked "Update" as "Pending". Submitting an update with a required field cleared is refused in the same way as on the new-page form.
- [x] **C3** While the update is pending, and again while it is rejected, an anonymous visitor in a private window sees the old version at `/instruments/rotary-evaporator`: the old Safe operation text, the old photo and the old "Last approved" line. The new text is not in the page or in the server's answer, and the new photo's address is "not found". An automated test checks all of it (M3).
- [x] **C4** While the update is pending, the author presses "Suggest an update" again and gets the pending update, not a new copy. They change the Safe operation text again and save. An admin who then opens the update from "Pages to review" sees the latest text. An admin who had opened the preview before that change is refused with "This page changed since you opened it. Review it again." when approving.
- [x] **C5** Automated tests that call the server directly show the following. A second update of a page with a pending update is refused with "An update is awaiting review.", and nothing is stored. Of two updates submitted at the same moment, exactly one is accepted. A second approved contributor and an admin who didn't post the page are refused when they suggest an update to it, and nothing is stored.
- [x] **C6** "Pages to review" lists the update marked "Update", with the contributor's name and the date it was submitted. It is in the same oldest-first list as the new pages, which stay marked "New".
- [x] **C7** The admin opens the update. The preview shows it exactly as the public page will show it. The admin can open the live version next to it and see the old and new Safe operation text and photos. At 375 px both can be read with no sideways scrolling.
- [x] **C8** Rejecting the update with an empty note is refused. With a note, it shows a confirmation and leaves the list. The author's "My submissions" shows the update "Rejected" with the note word for word. Pressing "Suggest an update" on the page's row, or opening the update, shows the fix form with the note above it and "Resubmit for review". Resubmitting puts it back in "Pages to review" as "Pending". The public page is unchanged throughout.
- [x] **C9** The author has the edit form of their pending update open, and an admin rejects it with a note. The author then presses "Save changes" without reloading. The update is pending again with the author's changes, and it is back in "Pages to review", where the admin sees those changes. The same holds for a pending new page.
- [x] **C10** The admin approves the update, and a confirmation links to the public page. An anonymous visitor at the same address sees the new Safe operation text, the new photo and "Last approved <today's date> by <the admin's name>". The old photo's address is "not found". The author's "My submissions" shows the update "Approved" with a link and no longer offers to edit it, and "Suggest an update" starts a new copy again.
- [x] **C11** An update that changes the name to "Rotary evaporator R-300" is approved. The original page is renamed: `/instruments/rotary-evaporator` shows the new name, and the author's "My submissions" shows the new name in the page's row. No second page exists: `/instruments/rotary-evaporator-r-300` is "not found".
- [x] **C12** An admin opens a published page with a pending update and presses "Delete page". A confirmation names the page; "Cancel" changes nothing. Confirming shows a confirmation. Afterwards an anonymous visitor gets "not found" at the page's address, at the photo addresses of the live version and of the pending update, and through the server. The update has left "Pages to review" and its author's "My submissions". An automated test checks all of it (M3). An admin can also delete one of their own published pages from its row in "My submissions".
- [x] **C13** Automated tests that call the server directly show that, after a page is deleted, previewing, approving or rejecting its pending update is refused. Its author can't change or resubmit it, and nothing is published. This also holds for an admin who opened the preview before the deletion.
- [x] **C14** The author, an approved contributor, presses "Request deletion" in the row of their published page in "My submissions" and confirms. The row shows "Deletion requested" and no "Request deletion". An anonymous visitor still sees the page unchanged. "Pages to review" lists the request marked "Deletion request", with the contributor's name and the date. A second approved contributor sees no "Request deletion" for the page.
- [x] **C15** The admin opens the deletion request and sees the live page as the public sees it. Rejecting it with an empty note is refused. With a note, the page stays public, and the author's row shows "Deletion request rejected" with the note word for word, and "Request deletion" again. The author requests deletion again, and the admin presses "Delete page" on the request and confirms. The page is then deleted as in C12 and leaves the author's "My submissions".
- [x] **C16** Automated tests that call the server directly show the following refusals, with nothing changed and no unapproved content returned:
  - Suggesting an update and requesting deletion refuse an anonymous visitor, a pending account, a rejected account and every approved contributor who didn't post the page. Suggesting an update also refuses an admin who didn't post the page.
  - A second deletion request while one is pending is refused.
  - Delete and the admin actions on updates and deletion requests (list, preview, approve, reject) refuse an anonymous visitor, a pending account, a rejected account and an approved contributor, also the page's own author.
  - An approved contributor doesn't see "Delete page".
- [x] **C17** Automated tests that call the server directly show that an anonymous visitor, a pending account, a rejected account and a second approved contributor get "not found" when they read someone else's pending or rejected update or its photo, or try to change or resubmit it. The author can; an admin can read it but not change or resubmit it.
- [x] **C18** After "This page changed since you opened it.", the admin goes offline and presses "Reload the page". A message says the page couldn't be loaded, with a way to try again. Back online, trying again shows the changed page, and approving it works (S04.2 F3).
- [x] **C19** The browser tests that check a public page's photo fail if the image doesn't load, and they check the new photo after an approved update (S04.1 F2).
- [x] **C20** These work at 375 px with no sideways scrolling: "My submissions" with updates, its row actions and deletion requests, the update preview with the live version, the deletion request, and the delete and request-deletion confirmations. `pnpm e2e` runs the update journey (C1–C3, C6–C8, C10), the delete journey (C12) and the deletion-request journey (C14, C15) at both widths.
- [x] **C21** `pnpm verify` and `pnpm e2e` pass.

## Requirement changes

Approved by the user on 2026-11-26 (`/design-epic E05` feedback, quoted in PRD §9) and applied to the PRD now, at the user's request: "Let me know if this makes sense and update requirements". The readings marked "open question" are the product-manager's simplest safe choice until the user confirms them.

| ID | Before | After | Why |
| --- | --- | --- | --- |
| US8 | Persona: Contributor. "The contributor edits a copy of the page. Students see the old version until approval, then the new version with a new approval date." | Persona: Contributor (the page's author). "Only the contributor who posted the page can suggest an update. They edit a copy of the page. Students see the old version until approval, then the new version with a new approval date. An update that changes the name renames the original page." | User: "Only contributor who posted can suggest an update" and "We rename the original page" (open questions 1, 2). |
| R6 | "While an update is pending, others see "an update is awaiting review" and cannot start another one." | "While an update is pending, its author can keep changing it, and an admin who opens it always sees the latest version. No second update of the page can be started." | User: "Contributor should be able to update page while request is pending and Admin will see updated request whenever they open the request." With answer 1, no one else can start an update, so the "others see" message has no audience. |
| US13 | Persona: Admin. "After confirmation, the page is gone from search, its URL shows "not found", and the assistant no longer uses it." | Persona: Admin, Contributor. "Only a published page can be deleted, only by an admin, from the page itself or its row in any list of pages. After confirmation, the page is gone from search, its URL shows "not found", and the assistant no longer uses it. The page's author, if a contributor, can request deletion: the request appears in the admins' list (US11), the page stays public until an admin deletes it, and an admin can reject the request with a note." | User: "Only published page can be deleted by admin. If contrinutor delete, request goes to admin" and "a button to delete only for admins in each row" (open questions 5, 6, 12). |
| US11 | "One list of pending pages and updates": "Oldest first, each marked "new" or "update", with the contributor and the date." | "One list of pending pages, updates and deletion requests": "Oldest first, each marked "new", "update" or "deletion request", with the contributor and the date." | Follows from the US13 change: the request "goes to admin". |
| US9 | "Lists every new page and update as pending, approved or rejected. A rejected item shows the admin's note and can be fixed and resubmitted." | "Lists every new page, update and deletion request as pending, approved or rejected. A rejected item shows the admin's note; a rejected page or update can be fixed and resubmitted. An approved deletion request leaves the list with its page (US13)." | Follows from the US13 change. |
| NFR4 | "…contributors edit only their own drafts" · tests: "…refused every admin action and every action on someone else's draft". | "…contributors edit only their own drafts, and suggest updates or request deletion only for pages they posted" · tests: "…refused every admin action, every action on someone else's draft, and every update or deletion request for a page someone else posted". | Follows from the US8 and US13 changes. |

PRD §7 lists two new deliberate differences from the brief: updates only by the page's author (the brief has contributors who "add and update safety pages" and suggest an update "to an existing page"), and deletion requests by contributors (the brief has only admins deleting). US9, US11 and NFR4 were accepted in E04. They are proven again for the new parts in this epic (C8, C14–C17).

## Stories

<!-- architect: one row per story. /build-epic updates the status. -->

| ID  | Story | Delivers | Covers | Status |
| --- | ----- | -------- | ------ | ------ |
| S05.1 | [Suggest an update to my published page](S05.1-suggest-update/story.md) | C1, C2, C3 (pending), C4, C5, C16 (suggest), C17 (pending), C19 (photo check), C20 | US8, R6 | done |
| S05.2 | [Review an update next to the live version](S05.2-review-update/story.md) | C3 (rejected), C6–C11, C16 (admin on updates), C17 (rejected), C18, C19, C20 | US8, R6 | done |
| S05.3 | [Delete a published page](S05.3-delete-page/story.md) | C12, C13, C16 (delete), C20 | US13 | done |
| S05.4 | [Request deletion of my page](S05.4-request-deletion/story.md) | C14, C15, C16 (deletion requests), C20 | US13 | done |

C21 is every story's definition of done.

## Build report

<!-- /build-epic rewrites this section on every run. -->

Run of 2026-11-26/27. Nothing is committed.

### Stories

| Story | Tickets | Review rounds | Browser test | Known gaps |
| --- | --- | --- | --- | --- |
| S05.1 Suggest an update to my published page | 6 (3 BE, 3 FE) | 2 (F1 major fixed) | Run 1 PASS | F2, F3 |
| S05.2 Review an update next to the live version | 5 (2 BE, 3 FE) | 1 | Run 1 PASS | F1 |
| S05.3 Delete a published page | 3 (1 BE, 2 FE) | 1 | Run 1 PASS | F1, F2, B1, B2 |
| S05.4 Request deletion of my page | 6 (3 BE, 3 FE) | 2 (F1 major fixed) | Run 1 PASS | F2 |

### Epic criteria

| Criterion | Delivered | By |
| --- | --- | --- |
| C1, C2, C4, C5 | yes | S05.1 |
| C3 | yes | S05.1 (pending), S05.2 (rejected) |
| C6–C11, C18 | yes | S05.2 |
| C12, C13 | yes | S05.3 |
| C14, C15 | yes | S05.4 |
| C16 | yes | S05.1 (suggest), S05.2 (admin actions), S05.3 (delete), S05.4 (requests) |
| C17 | yes | S05.1 (pending), S05.2 (rejected) |
| C19 | yes | S05.1 (`expectPhotoLoaded`, incl. S04.1 F2), S05.2 (new photo after approval) |
| C20 | yes | every story's e2e at 1280 and 375 px |
| C21 | yes | final checks below |

### Findings and bugs

- **Fixed:** S05.1 F1 (admin preview photo check didn't require a loaded image; also closes S04.1 F2); S05.4 F1 ("Delete page" on the request's page now shows the AC10 texts). S04.2 F3 is fixed by S05.2 AC10.
- **Disputed:** none.
- **Known gaps (minor):**
  - S05.1 F2: no test asserts the public page has no "Suggest an update" link. ~~F3: `apps/api/CLAUDE.md` doesn't name the `publishPage` test helper.~~ → fixed at `/complete-epic`.
  - S05.2 F1: `networkMode: 'always'` on the admin preview also turns off refetch on reconnect; after an offline failure the admin presses Retry.
  - S05.3 F1: a delete racing a save that reuses one of the deleted page's photos can give one 500 (not reachable from the browser; data stays whole). ~~F2: `apps/web/CLAUDE.md` `/admin/review` row lacks the "<name> was deleted." message.~~ → fixed at `/complete-epic`. B1: a harmless console 404 after deleting. B2: Escape closes the delete confirmation only while focus is inside it.
  - S05.4 F2: stale comment on `Instrument.publishedRevision` in `instrument.entity.ts`.

### Migrations

| Migration | Changes | Ran on the development database |
| --- | --- | --- |
| `1795702553949-AddOneOpenUpdateIndex` | unique partial index `instrument_revisions_one_open_update_idx` | yes, 2026-11-26, approved by the user |
| `1795722427001-CreateDeletionRequests` | new table `deletion_requests` | yes, 2026-11-27, approved by the user |

### Differences from the design (from the tickets' notes)

- S05.1: an existing E04 e2e check (S04.2 AC15 AC5) now expects two links on the approved row (the architect ruled it a correct update); the suggest form keeps the S03.1 403 text; the DB-index fallback for two simultaneous updates is unit-tested, since the lock serialises them.
- S05.2: the admin preview query uses `networkMode: 'always'` and hides the submitter line while reloading; approval waits for the cached public page to reload; `VersionSection.tsx` added.
- S05.3: `DELETE` needs `Content-Type: application/json` (origin guard); every 404 on submitting a form now says "This page no longer exists. It may have been deleted."; `delete-messages.ts` and `deleted-instrument.response.ts` added.
- S05.4: the author check runs before the admin check (a non-author admin gets the not-author message); the read route also answers a rejected request (without the note); a second reject says "This request has already been reviewed."; the queue joins the live name through `Instrument.publishedRevision`; `DeletePageConfirmation` takes a `failureFor` prop.

### Where to look first

- `apps/api/src/modules/submissions/submissions.service.ts` (`suggestUpdate`, `listMine`)
- `apps/api/src/modules/review/instrument-deletion.service.ts`
- `apps/api/src/modules/submissions/deletion-requests.service.ts`, `apps/api/src/modules/review/deletion-requests-review.service.ts`, `review.service.ts` (queue)
- `apps/web/src/pages/admin-review-submission/ReviewSubmissionPage.tsx`, `apps/web/src/api/review.ts`
- `apps/web/src/pages/suggest-update/SuggestUpdatePage.tsx`
- `apps/web/src/pages/admin-deletion-request/DeletionRequestPage.tsx`, `apps/web/src/components/DeletePageConfirmation.tsx`

### Final checks (2026-11-27; repeated by `/complete-epic` on 2026-12-09 with the same counts)

- `pnpm verify`: pass — shared 214, API unit 141, web 508, integration 546; build OK.
- `pnpm e2e`: 92 passed at 1280 and 375 px.
- `node .claude/tools/docs-check.mjs`: OK (151 docs, 8 epics).

### How to try it

Run `pnpm qa:serve` and open `http://localhost:4100`. Setup admin: `setup.admin@labsafe.test` / `setup-admin-password`.

**Contributor (author):**
1. Sign up, have the admin approve the account, submit a page; the admin approves it.
2. In "My submissions", press "Suggest an update" on the live row; change the Safe operation text and photo; submit. The row shows "Update · Pending".
3. In a private window, open the public page: it still shows the old text and photo.
4. Press "Suggest an update" again: it opens your pending update; change it and save.
5. Press "Request deletion", confirm: the row shows "Deletion requested".

**Admin:**
1. Open "Pages to review": the update is marked "Update", the request "Deletion request".
2. Open the update, press "Show the live version"; reject with a note. The author sees the note and resubmits.
3. Approve the resubmitted update: the public page shows the new text, photo and today's "Last approved".
4. Open the deletion request; reject it with a note, or press "Delete page" and confirm.
5. After deleting, the public address shows "Page not found" and the page is gone from "My submissions".
6. Repeat at 375 px width.

## Verification

<!-- architect, /complete-epic: **GREEN** or **RED** · date, then the evidence. -->

**GREEN** · 2026-12-09

- **Stories:** S05.1 to S05.4 are each architect APPROVE with verification GREEN ([S05.1](S05.1-suggest-update/review.md) round 2, [S05.2](S05.2-review-update/review.md) round 1, [S05.3](S05.3-delete-page/review.md) round 1, [S05.4](S05.4-request-deletion/review.md) round 2) and browser test run 1 PASS. No blocker or major finding or bug is open; there were no feedback rounds.
- **Criteria:** every story criterion has a test titled with it: S05.1 AC1 to AC11, S05.2 AC1 to AC11, S05.3 AC1 to AC9, S05.4 AC1 to AC11 (in `apps/api/test`, `apps/web/src`, `packages/shared/src` and `e2e/tests`). C1 to C20 are delivered as the Build report's table maps them; C21 by the checks below.
- **Checks today:** `pnpm verify` passed (shared 214, API unit 141, web 508, integration 546; docs-check OK, 151 docs). `pnpm e2e`: 92 passed at 1280 and 375 px. `node .claude/tools/docs-check.mjs` after this update: OK (151 docs, 8 epics).
- **Code against design:** the two migrations match their entities and `ALL_MIGRATIONS` lists them (`instrument_revisions_one_open_update_idx` exactly as I3; `deletion_requests` with the review and status CHECKs, the unique `instrument_id` with `ON DELETE CASCADE` and the `(status, requested_at)` index). The four new routes have the access level of the design's "Who may do what" table. The delete is one transaction in the E05-D6 lock order. No `deleted_at` was added (E05-D1).
- **Documents brought up to date:** [design doc](../../technical-design/design-doc.md) §3, §4, §5, §6.1, §6.2, §7, §8, new I12, I13 and D16 (hard delete, `deletion_requests`, the one-open-update index, the new routes and codes); [design.md](design.md) (the as-built differences of the tickets' notes, open question 1 closed); the "UI states" of S05.2, S05.3 (the suggest form's 404) and S05.4; `apps/api/CLAUDE.md` names `publishPage` (S05.1 F3 closed); `apps/web/CLAUDE.md` `/admin/review` gives "<name> was deleted." (S05.3 F2 closed) and `/contribute/suggest-update/:slug` the 404 text.
- **Known gaps (minor, left open):** S05.1 F2 (no test that the public page has no "Suggest an update"); S05.2 F1 (no refresh of the preview on reconnect); S05.3 F1 (a delete racing a hand-written save that reuses the deleted page's photo can give one 500), B1 (a console 404 after deleting), B2 (Escape only with focus inside the confirmation); S05.4 F2 (the stale comment on `Instrument.publishedRevision`, `apps/api/src/modules/instruments/instrument.entity.ts:50-54`, a code comment the architect does not edit).
- **For later epics:** E06 search and E07 assistant must test against a pending update of a live page and a deleted page (design doc §7), and E06 shows "Delete page" in each search result row for admins (open question 6).

## Open questions

1. **Who can suggest an update?** *Answered by the user: "Only contributor who posted can suggest an update."* Read as: only the page's author, the account that submitted its first version, whether a contributor or an admin. An admin who didn't post the page can't suggest an update either, since the answer says "only". **Risk:** if the author leaves the lab or doesn't fix a page that is wrong or unsafe, no one can correct it. The only way out is for an admin to delete it, which leaves students with no page, and to submit a new one. **Still open:** should admins also be able to suggest an update to any page? It would be a one-line change to US8 and C1, C5 and C16.
2. **Does a page keep its address when an update renames the instrument?** *Answered by the user: "We rename the original page."* Read as: the same page takes the new name everywhere it is shown, and no second page is created (C11). **Still open:** whether the address changes too. Chosen: it keeps its address (`/instruments/rotary-evaporator` shows "Rotary evaporator R-300"), so links students already use keep working, and it follows the research pattern "the approved version stays live at the same URL". The alternative is a new address from the new name. The old address would then answer "not found", and existing links and bookmarks would break.
3. **What does "Suggest an update" do while the author has a rejected update of the page?** Chosen: it opens that rejected update's fix form with the note, so a page never has two updates in progress. This replaces the first design's question about resubmitting a rejected update after another one was approved: with one author and one update at a time, that case can no longer happen.
4. **What happens to a deleted page's entries in "My submissions"?** Chosen, not yet answered: they disappear, as US13 says "the page is gone". A deletion request makes the usual case clear to the author, because they asked for it. The author of a pending update still isn't told why it vanished when an admin deletes directly (there are no notifications, PRD §6).
5. **Which pages can be deleted?** *Answered by the user: "Only published page can be deleted by admin."* As chosen: published pages only, with any update and deletion request of them.
6. **Where does the admin delete a page?** *Answered by the user: "These controls should be visible with each preview for published guideline. Like a button to delete only for admins in each row."* No list of all published pages exists yet, so "each row" is read as each row of a published page in the lists that exist. In this epic: the author's rows in "My submissions" carry "Suggest an update" and, for contributors, "Request deletion". Admins see "Delete page" in their own published rows in "My submissions", on a deletion request in "Pages to review", and on the public page. That last one is the only way for an admin to reach every page until search exists. E06 must add "Delete page" to each search result row for admins, since a search result is the one row that shows every published page as a preview (name, photo, room, hazard badge, US1). **Still open:** if you meant a new admin list of all published pages in this epic, with "Delete page" in each row, that is a new screen. Say so and it becomes one more criterion.
7. **Can a deletion be undone?** *Answered by the user: "OK".* No, not in the app. A new page with the same name can be submitted later; it never shows the deleted page's content.
8. **Who sees "An update is awaiting review."?** *Answered by the user: "OK"*, but the answer to question 1 changes it. Only the author can start an update, and "Suggest an update" now opens their pending one (R6 change), so no one sees the message on screen. It remains the server's refusal of a second update (C5), for example from a second browser tab. Students see no sign of a pending update.
9. **What happens when an admin rejects a page while its author has the form open?** *Answered by the user: "Lets simplify this. When author submit a form, admin gets a new request with updates."* Read as: the author's save always sends their changes to the admin. If the item was rejected in the meantime, it is pending again in "Pages to review" with those changes, as a resubmission is in E04 (C9). This is how the app already behaves, so S04.3 F1 is closed as intended behaviour and leaves this epic. **Risk (minor):** the author may resubmit without having read the admin's note, and as in E04, resubmitting clears the note. The admin sees the changes and can reject again with the same note.
10. **Which known gaps belong in E05?** Chosen: S04.2 F3, because update previews hit the same "changed since you opened it" path, and S04.1 F2, because C10 depends on the new photo really loading. S04.3 F1 is closed by question 9. S04.4 F1 and F2 stay for before E06, and the other gaps stay in the brief.
11. **Is the old photo still public after an update replaces it?** Chosen: no. Only the live version's photo is public, which matches E04's rule for a photo replaced while fixing a rejected page.
12. **What is a contributor's deletion request, and where does it appear?** The user said: "If contrinutor delete, request goes to admin." Chosen:
    - Only the page's author, if an approved contributor, can request deletion, from their row in "My submissions". This matches question 1.
    - It appears in "Pages to review" marked "Deletion request", as an item in the same list (US11). The admin either deletes the page with the usual confirmation or rejects the request with a note, as for pages and updates (US12).
    - The page stays public until then. A page has one pending request at most, and the author can't withdraw it.
    - **Effort:** this is a third kind of item in the review flow and probably one more story for one developer.
    - **Still open:** should other contributors also be able to request deletion, for example for an instrument that has left the lab while its author has gone too?

## Changes

- 2026-11-26 · Goal, requirements, rules, scope, out of scope, acceptance criteria C1–C20 and open questions written from the epic list's goal, scope and exit criteria (`/design-epic`, first design). The old exit criteria became C3 and C10 (old version while pending, new version and date after approval), C4 (awaiting review), C12 (not found after deletion, update leaves the queue) and C20. Added from the E04 acceptance log and `docs/BRIEF.md`: the "Update" mark (US11, C6), the live version next to an update (US12, C7), updates in "My submissions" (US9, C2, C8, C10), delete in the NFR4 refusal tests and the "someone else's draft" tests for updates (C14, C15), and the pending-update leak case for R1 (C3). The old scope's "swaps the published version in one transaction" and "a soft delete" are technical choices left to the architect's design.md. The old "Change requests" section was dropped. Known gaps S04.3 F1, S04.2 F3 and S04.1 F2 moved into scope (open question 10). No requirement changes.
- 2026-11-26 · Architect (`/design-epic`, first design): [design.md](design.md) written, stories S05.1–S05.4 and their tickets added to the story table. No acceptance criterion changed. The design chooses a hard delete instead of the design doc's planned `deleted_at` (E05-D1, design open question 1).
- 2026-11-26 · Product-manager (`/design-epic` revision, user feedback word for word: "Answering open questions: 1- Only contributor who posted can suggest an update 2- We rename the original page 3- Only published page can be deleted by admin. If contrinutor delete, request goes to admin 4- These controls should be visible with each preview for published guideline. Like a button to delete only for admins in each row 5- OK 6- OK 7- Lets simplify this. When author submit a form, admin gets a new request with updates General feedback on R6: Contributor should be able to update page while request is pending and Admin will see updated request whenever they open the request. Let me know if this makes sense and update requirements"). The user's 1–7 answer epic open questions 1, 2, 5, 6, 7, 8 and 9, in that order.
  - Only the page's author suggests updates. "Suggest an update" moved from the public page to the author's rows in "My submissions", and opens an existing pending or rejected update instead of a new copy.
  - R6 lets the author keep changing a pending update. A rename renames the original page at the same address.
  - Contributors' deletion requests were added (new C14, C15), and admins also get "Delete page" in their own rows, with an E06 obligation for search rows.
  - Old C16 (S04.3 F1, hold a save that would hide a note) was replaced by new C9 (a save always goes to the admin). Old C9 (another contributor suggests after a rejection) was dropped. Old C5 was merged into C4. C1, C5, C8, C10–C12 and the refusal tests C16 were reworded, and the criteria renumbered to C1–C21.
  - Requirement changes to US8, R6, US13, US11, US9 and NFR4 were recorded and applied to the PRD. Open questions were rewritten with the answers; questions 1, 2, 6 and 12 remain partly open.
  - **The story table above still uses the old criterion numbers.** The architect must revise design.md and the stories.
- 2026-11-26 · Architect (`/design-epic` revision, same feedback): [design.md](design.md), the stories and their tickets revised for C1–C21. Story table renumbered. S05.1 "Suggest an update to my published page" (the action moved to the author's row in "My submissions"), S05.2 gains the failed reload (C18), S05.3 "Delete a published page" gains the admin's own rows, and the old S05.4 "No lost note, no stale preview" is replaced by S05.4 "Request deletion of my page" (C14, C15). Decisions: E05-D2 widened to one open (pending or rejected) update per page; new E05-D3 (the author is `created_by`; actions from the author's live row, no `update-status` route), new E05-D4 (the `deletion_requests` table, migration `CreateDeletionRequests`); old E05-D3, D4 and D5 dropped. No acceptance criterion changed.
- 2026-12-09 · Architect (`/complete-epic`): "Verification" written, GREEN. The as-built differences recorded in [design.md](design.md), the stories' "UI states" (S05.2, S05.3, S05.4) and the project [design doc](../../technical-design/design-doc.md) (hard delete as D16, `deletion_requests`, I3 as built, I12, I13, the new routes and the codes `UPDATE_IN_PROGRESS` and `DELETION_ALREADY_REQUESTED`). Documentation gaps S05.1 F3 and S05.3 F2 fixed in `apps/api/CLAUDE.md` and `apps/web/CLAUDE.md`. No acceptance criterion changed.
- 2026-12-09 · Product-manager (`/complete-epic`): C1–C21 ticked against the evidence (S05.1–S05.4 reviews APPROVE, qa.md run 1 PASS each, a titled test for every story criterion, `pnpm verify` and `pnpm e2e` 92 passed). Accepted GREEN in the [PRD acceptance log](../../prd/PRD.md#8-acceptance-log). The requirement changes above were already in the PRD from 2026-11-26; their wording was checked against the "After" column and left unchanged. Open questions 1, 2, 4, 6 and 12 still wait on the user and are listed in [the brief](../../BRIEF.md).
