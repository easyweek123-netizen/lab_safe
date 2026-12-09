---
status: approved # draft | approved (set by /build-epic)
updated: 2026-12-09
---

# E05 technical design

| **Author** | architect |
| --- | --- |
| **Status** | see `status:` above |
| **Date** | 2026-11-26 |
| **Reviewer** | the user (approves by running `/build-epic`) |

## Objective

Let a page's author suggest updates to it while students keep the approved version (US8), with at most one update in progress per page that the author can keep changing (R6). Admins review updates next to the live version (US11, US12) and delete published pages completely (US13). A contributor author can request deletion, which an admin deletes or rejects. Nothing unapproved or deleted leaks (R1, M3). Close the E04 gaps S04.2 F3 and S04.1 F2.

## Background

E04 built the revision workflow: `instruments.slug` and `published_revision_id` (I2), `version` (E04-D2), the review columns, the queue, preview, approve, reject, the public `GET /instruments/:slug` through `PublishedInstrumentsQuery` (I1), and the photo rule (I11, E04-D7). `instruments.created_by` already records the account that submitted the first version, so it **is** the page's author. Approve keeps an existing slug and only moves the pointer, so approving an update and renaming need no new code. `PUT /submissions/:id` already lets the author correct a pending revision and resubmits a rejected one, which is the user's answer 7 (a save always goes to the admin). Because only the author updates, the live photo is always the author's own upload, so the E04 photo checks hold unchanged. Missing: creating an `UPDATE` revision, the one-update rule (I3 is planned, not built), the author's row actions, the live version in the preview, delete, and deletion requests.

## Requirements

US8, US13, R6, and the new parts of US9, US11, US12, NFR4, R1 and M3. Criteria C1–C21 and the open questions with the options chosen: [epic.md](epic.md).

## Design

```mermaid
stateDiagram-v2
  state "UPDATE revision" as U {
    [*] --> PENDING: POST /instruments/:slug/updates (author only, no open update)
    PENDING --> PENDING: author saves (version + 1)
    PENDING --> REJECTED: admin rejects with a note
    REJECTED --> PENDING: author saves (resubmitted)
    PENDING --> APPROVED: admin approves; published_revision_id moves here, slug unchanged
  }
  state "Deletion request" as R {
    [*] --> REQ_PENDING: POST /instruments/:slug/deletion-request (contributor author)
    REQ_PENDING --> REQ_REJECTED: admin rejects with a note
    REQ_REJECTED --> REQ_PENDING: author requests again
  }
  note right of R: DELETE /admin/instruments/:slug removes the instrument, every revision, its request and their photos
```

```mermaid
sequenceDiagram
  participant A as Author's browser
  participant S as SubmissionsService
  participant DB as PostgreSQL
  A->>S: POST /instruments/rotary-evaporator/updates {SafetyPageContent}
  S->>DB: BEGIN; SELECT instrument WHERE slug FOR UPDATE
  alt not published
    S-->>A: 404 NOT_FOUND
  else caller isn't instruments.created_by
    S-->>A: 403 FORBIDDEN "Only the page's author can suggest an update."
  else an UPDATE revision of it is PENDING or REJECTED
    S-->>A: 409 UPDATE_IN_PROGRESS
  else
    S->>DB: room and own-photo check; INSERT revision UPDATE, PENDING (+ child rows); COMMIT
    Note over DB: unique partial index refuses a second open update (backstop, also 409)
    S-->>A: 201 Submission
  end
```

## Technical implementation

### Data models

Two migrations, each shown to the user before it runs:

- **`AddOneOpenUpdateIndex`** (S05.1 BE-01): unique partial index `instrument_revisions_one_open_update_idx` on `instrument_revisions (instrument_id) WHERE kind = 'UPDATE' AND status IN ('PENDING', 'REJECTED')` (I3, widened by E05-D2). Existing data has only `NEW` revisions.
- **`CreateDeletionRequests`** (S05.4 BE-01): table `deletion_requests`: `id` uuid, `instrument_id` (unique, FK `ON DELETE CASCADE`), `requested_by` (FK users, `RESTRICT`), `requested_at`, `status` (`PENDING` | `REJECTED`, CHECK from a shared constant), `reviewed_by`, `reviewed_at`, `review_note` (the same shape CHECK as revisions: pending has none, rejected all three with a non-blank note), `created_at`, `updated_at`; index `(status, requested_at)` for the queue. One row per page, reused when the author asks again (E05-D4).

The `deleted_at` column planned in the design doc is **not** added (E05-D1).

| Rule (epic.md "Rules") | Enforced by |
| --- | --- |
| Only the author suggests an update | `@Contributor()`, then `instrument.created_by = caller` in `SubmissionsService.suggestUpdate`; otherwise 403 `FORBIDDEN` "Only the page's author can suggest an update." |
| Only a published page is updated, requested or deleted | The instrument is found by `slug` (set only at first approval); none → 404 |
| One open update per page (R6), also at the same moment | Under the instrument lock, an `UPDATE` revision `PENDING` or `REJECTED` → 409 `UPDATE_IN_PROGRESS`; the partial index is the backstop, its 23505 mapped to the same 409 by `isOpenUpdateTaken` (pattern `users.service.ts`; unit-tested, since the lock already serialises two requests) |
| The author keeps changing the open update; the admin sees the latest | E03/E04 `PUT /submissions/:id` (I9) unchanged; the preview reads the row as it is now; approve's `version` check (E04-D2) |
| A save always reaches the admin (answer 7) | E04 `PUT`: a `REJECTED` revision becomes `PENDING` again on save, whichever form sent it |
| Approval replaces the live version at the same address; a rename keeps it | E04 approve, unchanged: slug set only while null |
| Only the live photo is public | E04 `isPublishedPhoto`, unchanged |
| Only a contributor author requests deletion; one pending at a time | `@Contributor()`, then author (403 "Only the page's author can request its deletion.", also for an admin who didn't post it) and then role `CONTRIBUTOR` (403 "Admins delete pages directly.") in `DeletionRequestsService.request` under the instrument lock; `PENDING` → 409 `DELETION_ALREADY_REQUESTED`; unique `instrument_id` is the backstop |
| Deleting removes everything at once | One transaction in `InstrumentDeletionService` (E05-D1) |
| No deadlocks | Lock order: revisions, then their instrument (approve, delete). Suggest and request lock only the instrument; `PUT` and reject lock only their own row (E05-D6) |

### API layer

New shared items, exact fields in each story's "API contract": codes `UPDATE_IN_PROGRESS`, `DELETION_ALREADY_REQUESTED` (409); `SubmissionSummary.kind` and `.livePage`; `ReviewSubmission.liveSlug`; `DeletedInstrument`; `ReviewQueueItem.kind` widened to `ReviewItemKind` (`NEW`, `UPDATE`, `DELETION_REQUEST`); `DeletionRequest`, `DeletionRequestReview`.

| Method | Path | Who may call | Request → Response | Errors |
| ------ | ---- | ------------ | ------------------ | ------ |
| POST | /instruments/:slug/updates | Contributor (the author) | `SafetyPageContent` → 201 `Submission` (`UPDATE`, `PENDING`) | 400, 401, 403, 404, 409 `UPDATE_IN_PROGRESS` |
| GET | /submissions/mine | Contributor | rows gain `kind`; the live row `livePage` | 401, 403 |
| GET | /admin/submissions/:id | Admin | `ReviewSubmission` gains `liveSlug` (for `UPDATE`) | as E04 |
| DELETE | /admin/instruments/:slug | Admin | → 200 `DeletedInstrument` | 400, 401, 403, 404 |
| POST | /instruments/:slug/deletion-request | Contributor (the author, role contributor) | → 201 `DeletionRequest` | 400, 401, 403, 404, 409 `DELETION_ALREADY_REQUESTED` |
| GET | /admin/review-queue | Admin | items of kind `DELETION_REQUEST` join the oldest-first list | as E04 |
| GET | /admin/deletion-requests/:id | Admin | → `DeletionRequestReview` (the live page as public) for a request of any status, never its note | 400, 401, 403, 404 |
| POST | /admin/deletion-requests/:id/reject | Admin | `RejectSubmissionRequest` → `ReviewDecision` | 400, 401, 403, 404, 409 `ALREADY_REVIEWED` "This request has already been reviewed." |

Modules: suggest goes in `SubmissionsModule` (`instrument-updates.controller.ts`). Delete and the admin's deletion-request routes go in `ReviewModule` (`admin-instruments.controller.ts`, `instrument-deletion.service.ts`, `admin-deletion-requests.controller.ts`, `deletion-requests-review.service.ts`); it imports `InstrumentsModule` for `PublishedInstrumentsQuery`. The author's request goes in `SubmissionsModule` (`deletion-requests.controller.ts`, `deletion-requests.service.ts`). The entity `DeletionRequest` sits in `instruments/` with the other page entities (`ManyToOne` to `Instrument` with the named unique key, not `OneToOne`). Responses are mapped in `deleted-instrument.response.ts` and `deletion-request.response.ts`. The queue's deletion requests join the live name through the existing relation `Instrument.publishedRevision` (read only). No cycles.

### UI layer

| Route | Who sees it | Loading | Empty | Error | Success |
| ----- | ----------- | ------- | ----- | ----- | ------- |
| `/contribute` | contributor, admin | as E04 | as E04 | as E04; a failed row action: `alert` in the row | rows marked "Update"; the live row: "Suggest an update"; "Request deletion" / "Deletion requested" / "Deletion request rejected" (contributor); "Delete page" (admin) |
| `/contribute/suggest-update/:slug` (new) | the author | `status` "Loading…" | — | "Page not found"; not the author: "Only the page's author can suggest an update."; `alert` + Retry; the form's messages (a 403 on submit keeps "Your account can't submit pages."; a 404, the page deleted meanwhile: "This page no longer exists. It may have been deleted.") | h1 "Suggest an update", the form filled from the live page; an open update: a link to it, no form |
| `/instruments/:slug` | anyone; "Delete page" for admins | as E04 | — | as E04 | at the end, for admins: "Delete page" with its confirmation |
| `/admin/review` | admin | as E04 | as E04 | as E04 | rows "New", "Update", "Deletion request" ("Requested by", "Requested"); after a delete "<name> was deleted." with no "Open the public page"; after rejecting a request "The deletion request for <name> was rejected." |
| `/admin/review/:id` | admin | as E04 | — | as E04; a failed reload: `alert` + "Try again", no stale preview and no submitter line; a 404 decision: "This page no longer exists. It may have been deleted." | h1 "Review an update"; "Show the live version" |
| `/admin/deletion-requests/:id` (new) | admin | `status` "Loading…" | — | "Page not found", also on a 404 refresh (the page was deleted); `alert` + Retry; decision failures; a request no longer pending: "This request has already been reviewed.", no actions | h1 "Review a deletion request", the live page, "Delete page" and "Reject request" with a note |

One `DeletePageConfirmation` component in `src/components/` serves the three places that delete; it takes `headingLevel` and, for the request's page, `failureFor` (the S05.4 texts instead of the S05.3 ones). The two versions in the preview sit side by side from 1024 px and one under the other below, each a `section` labelled "Update" or "Live version" (`VersionSection`); the live one reads the public route, so it is exactly what students see (E05-D5). The preview's query uses `networkMode: 'always'` so an offline reload fails at once (C18); this also stops its refresh on reconnect (S05.2 F1). "Delete page" goes at the end of the public page, so the 375 px first screen (S04.2 C9) is unchanged.

### Testing

- **Unit:** the new shared schemas and codes.
- **Integration:** suggest (201, 400, 403 non-author, 404, 409 pending and rejected, two at once); `livePage` in "My submissions"; the pending and rejected leak checks (M3); someone else's update 404s; queue, preview, approve, reject and rename of an update; a save after a rejection (C9); delete (rows and photos gone, every reader 404, refusals, delete during an open preview, same name later); request, reject and re-request deletion with their refusals.
- **Web:** every state in the UI table with MSW.
- **e2e (both widths):** the suggest journey, the update journey (C1–C3, C6–C8, C10), the delete journey (C12) and the deletion-request journey (C14, C15). Photo checks assert the image loaded (`naturalWidth > 0`, C19).

## Additional considerations

### Privacy

No new personal data: a deletion request stores account ids and a note. Deleting removes the page's content, photos and request for good (NFR5).

### Security

The public answer is unchanged, so it can't hint at a pending update or request. Every new route refuses before reading. A non-author gets 403, not 404, on suggest and request: the page is public, so its existence is no secret; someone else's update stays 404 (E03-D4). `DELETE` passes `RequestOriginGuard` (JSON content type).

#### Who may do what

| Endpoint or screen | anonymous | pending, rejected | contributor, not author | contributor author | admin, not author | admin author |
| --- | --- | --- | --- | --- | --- | --- |
| `POST …/updates`, "Suggest an update" | ✗ 401 | ✗ 403 | ✗ 403, hidden | ✓ | ✗ 403, hidden | ✓ |
| `GET`, `PUT /submissions/:id` of the update, its photo | ✗ 404 | ✗ 404 | ✗ 404 | ✓ | read ✓, `PUT` ✗ 404 | ✓ |
| Queue, previews, approve, reject (updates, requests) | ✗ 401 | ✗ 403 | ✗ 403 | ✗ 403 | ✓ | ✓ |
| `DELETE /admin/instruments/:slug`, "Delete page" | ✗ 401 | ✗ 403 | ✗ 403, hidden | ✗ 403, hidden | ✓ | ✓ |
| `POST …/deletion-request`, "Request deletion" | ✗ 401 | ✗ 403 | ✗ 403, hidden | ✓ | ✗ 403, hidden | ✗ 403, hidden |
| Anything of a deleted page | ✗ 404 | ✗ 404 | ✗ 404 | ✗ 404 | ✗ 404 | ✗ 404 |

### Performance

Suggest and request are one lookup by the unique slug plus one indexed check. `livePage` comes from the same "My submissions" query (the open update is among the author's own rows; the request is one join). The queue is two indexed queries merged in memory. Delete touches one instrument's few rows.

### Deployment

Two migrations, `AddOneOpenUpdateIndex` and `CreateDeletionRequests`, each shown to the user before it runs. No new settings or dependencies. Design doc §3 (no `deleted_at`, `deletion_requests`, I1, I3, I12, I13), §4 (the new routes, the hard delete), §6.1, §7 and §8 (the codes) were updated at `/complete-epic` on 2026-12-09, with D16.

## Decisions

| # | Decision | Why | Options considered |
| --- | -------- | --- | ------------------ |
| E05-D1 | Delete is a hard delete in one transaction: the instrument, every revision with its child rows, its deletion request, and their photos no other revision shows | Nothing deleted can leak, because nothing remains; E06 search and E07 assistant need no extra filter; no restore is required (epic question 7); the slug becomes free | Soft delete with `deleted_at` (every read path, now and in E06, E07, must filter it: one forgotten filter is a leak) |
| E05-D2 | One **open** update per page: `PENDING` or `REJECTED`, by a unique partial index plus a row lock on the instrument, one 409 code | "Suggest an update" opens the open update (epic question 3), so the server must never hold two; the database guarantees it under concurrency | Only `PENDING` (a rejected and a pending update of one page, two copies to reconcile); a check in the service only (races) |
| E05-D3 | The author is `instruments.created_by`; the author's live row in "My submissions" carries `livePage` (open update, deletion request), and the web shows actions only from it | No new column and no extra read endpoint; one query answers "may I, and is there an update"; the live photo is the author's, so photo rules stay as in E04 | A `GET …/update-status` read (dropped: only the author needs it now); a list of all published pages (epic question 6) |
| E05-D4 | A deletion request is its own table, one row per page, reused on re-request; it appears in the review queue as a third kind | It has no page content, so it can't be a revision; one row keeps "the latest request" trivial | A revision kind `DELETION` (every content column is required); a row per request (history nobody reads) |
| E05-D5 | The preview gets `liveSlug`, and the web reads the live version from the public route | The comparison is exactly what students see, with no second mapping | Embed the live display in `ReviewSubmission` |
| E05-D6 | Lock order: revisions before their instrument | Approve and delete can run at the same moment without a deadlock | Instrument first (deadlocks with approve) |

E05-D5 of the first design (`expectedStatus` on save) is withdrawn: the user's answer 7 makes a save always reach the admin.

## Risks

- **No one but the author can fix a page** (epic question 1): an admin can only delete it. Changing that later is a one-line rule in `suggestUpdate` and the row actions.
- **Hard delete can't be undone.** Mitigation: the confirmation names the page; it's an admin-only action.
- **Shared e2e database:** every spec uses unique names and its own pages, so deletes never touch another spec's page.

## Stories

1. [S05.1 Suggest an update to my published page](S05.1-suggest-update/story.md) · C1, C2, C3 (pending), C4, C5, C16 (suggest), C17 (pending), C19 (helper), C20 · depends on: none
2. [S05.2 Review an update next to the live version](S05.2-review-update/story.md) · C3 (rejected), C6–C11, C16 (admin on updates), C17 (rejected), C18, C19, C20 · depends on: S05.1
3. [S05.3 Delete a published page](S05.3-delete-page/story.md) · C12, C13, C16 (delete), C20 · depends on: S05.1
4. [S05.4 Request deletion of my page](S05.4-request-deletion/story.md) · C14, C15, C16 (requests), C20 · depends on: S05.3

C21 is every story's definition of done.

## References

- Design doc §3 (D3, I1–I3, I9, I11), §4, §6.1; [E04 design](../E04-review-publish/design.md) E04-D2, E04-D3, E04-D5, E04-D7, E04-D8; S04.2 [review](../E04-review-publish/S04.2-approve-publish/review.md) F3, S04.1 [review](../E04-review-publish/S04.1-review-queue-preview/review.md) F2.
- Soft-delete pitfalls: [brandur.org, soft deletion](https://brandur.org/soft-deletion), [thoughtbot, the hard truth about soft deletion](https://thoughtbot.com/blog/the-hard-truth-about-soft-deletion).
- One open row per parent: [PostgreSQL partial indexes](https://www.postgresql.org/docs/15/indexes-partial.html).
- Request for deletion by an author without the right, approved by admins: [AEM "Request for Deletion" workflow](https://experienceleaguecommunities.adobe.com/adobe-experience-manager-sites-8/aem-workflow-request-for-deletion-workflow-in-aem-aem-community-seeding-220864).

## Open questions

1. **Hard or soft delete?** Not answered. Chosen: hard (E05-D1). The design doc planned `deleted_at`; it was updated on 2026-12-09 (design doc D16).
2. **The address of a new page with a deleted page's name.** Not answered. Chosen: it may get the freed address (`rotary-evaporator`) and shows only its own content.
3. **Where the admin lands after deleting.** Chosen: "Pages to review" with "<name> was deleted." from the public page and from a deletion request; from "My submissions", the same list with the same message.
4. **Can an author with a rejected update start a fresh copy?** Chosen: no, "Suggest an update" opens the rejected one with its note (E05-D2); the author may change every field there.
5. **A non-author calling suggest or request.** Chosen: 403 with the reason, since the page is public; someone else's update stays 404.
6. **Side-by-side width.** Not answered. Chosen: from 1024 px; below that one under the other.

## Changes

- 2026-11-26 · `/design-epic` revision after the user's answers (epic.md "Changes"). Only the author updates (E05-D3, `created_by`); one open update, pending or rejected (E05-D2); contributor deletion requests added (E05-D4, migration `CreateDeletionRequests`, S05.4 rewritten as "Request deletion of my page"). Dropped: `GET …/update-status` and the action on the public page (old E05-D4), `expectedStatus` (old E05-D5), the photo rule for another account's live photo (old E05-D3), R6 on resubmission. The failed-reload fix (C18) moved to S05.2. Old open questions 3–5 and 7 answered or obsolete.
- 2026-12-09 · `/complete-epic`, as built: the rule table names the 403 texts and the order of the deletion-request checks (author first, then role) and `isOpenUpdateTaken`; the API table says the request's read answers any status without the note and gives the second reject's text; "Modules" names the two response mappers, the `ManyToOne` key and the queue's join through `Instrument.publishedRevision`; the UI table adds the 404 "This page no longer exists. It may have been deleted." on the suggest form and in the preview, "<name> was deleted." and the request texts on `/admin/review`, the hidden submitter line during a reload, and "Page not found" on a 404 refresh of a request; "UI layer" names `VersionSection`, the confirmation's `headingLevel` and `failureFor`, and `networkMode: 'always'`. Open question 1 is closed: design doc §3, §4, §6, §7, §8 and D16 now describe the hard delete.
