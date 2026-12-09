# Review: S05.4

<!-- architect. blocker: an acceptance criterion broken, a refused role gets in, data lost or leaked, a test weakened.
     major: a named rule, edge case or screen state wrong, or a criterion without a real test.
     minor: anything else; it becomes a known gap. -->

## Round 1 · 2026-11-26 · verdict: CHANGES

`pnpm verify`: ✅ (shared 214, API unit 141, web 503, integration 546, docs-check OK); `pnpm e2e`: ✅ 92 passed (FE-03).

- F1 [major][fe] `apps/web/src/pages/admin-deletion-request/DeletionRequestPage.tsx:62`: AC10 covers sending from "the request's page" with no exception for the delete, but "Delete page" there uses `DeletePageConfirmation` unchanged, so its failures show the S05.3 AC7 texts: a 403 shows "Only admins can delete pages." instead of the server's message, and a 404 shows "This page has already been deleted." instead of "This page no longer exists. It may have been deleted.". No `S05.4 AC10` test covers the delete on this page. Fix: give `DeletePageConfirmation` an optional prop for its failure text that defaults to the S05.3 `deleteFailure`, so the public page and the admin's live row stay as they are. `DeletionRequestPage` passes `deletionRequestFailure`, and a 404 may keep "Back to pages to review". Add `S05.4 AC10` tests in `DeletionRequestPage.test.tsx` for a delete that fails offline, with 401, 403 (the server's message), 404 and 500, each with one `alert` and nothing else changed. Update the `deletion-request-messages.ts` line in `apps/web/CLAUDE.md` and FE-02's notes. Only the user can amend AC10 if they would rather keep the S05.3 texts here. → fixed: `DeletePageConfirmation` takes `failureFor` (default S05.3 texts); `DeletionRequestPage` passes `deletionRequestDeleteFailure`; five `S05.4 AC10` delete-failure tests added.
- F2 [minor][be] `apps/api/src/modules/instruments/instrument.entity.ts:51`: the comment on `publishedRevision` still says the relation "is only there to declare the key", but BE-03's queue now joins the live name through it. Fix: say it also serves read-only joins (the queue's live name, S05.4) and that services still write only `publishedRevisionId`.

Not a finding: a list already on screen is not reloaded when its own header link is followed (FE-03 note). This has been the E04 behaviour for every list (no polling). AC3 says "opens", and opening the page again reloads it, so the story is met.

Where to look first: `apps/web/src/pages/admin-deletion-request/DeletionRequestPage.tsx` (F1, where the delete is used), `apps/web/src/components/DeletePageConfirmation.tsx` (F1, where the failure-text prop goes), `apps/web/src/components/deletion-request-messages.ts` (F1, the AC10 texts)

## Round 2 · 2026-11-27 · verdict: APPROVE

`pnpm verify`: ✅ (web 508, docs-check OK, 150 docs)

- F1 verified fixed. `DeletePageConfirmation` takes an optional `failureFor` that defaults to `deleteFailure` (`apps/web/src/components/DeletePageConfirmation.tsx:21`, `:49`), so the S05.3 AC7 tests stay unchanged and pass. `DeletionRequestPage` passes `deletionRequestDeleteFailure` (`apps/web/src/pages/admin-deletion-request/DeletionRequestPage.tsx:68`; `apps/web/src/components/deletion-request-messages.ts:44`), which gives the AC10 texts and keeps "Back to pages to review" on a 404. Five `S05.4 AC10` delete-failure tests cover offline, 401, 403 with the server's message, 404 and 500. Each checks one `alert`, the path and the note left as they were, and both buttons enabled (`DeletionRequestPage.test.tsx:547`). `apps/web/CLAUDE.md` and FE-02's notes are updated.
- F2 [minor] is still open and goes to "Known gaps".

Where to look first: `apps/web/src/pages/admin-deletion-request/DeletionRequestPage.test.tsx` (the new AC10 delete tests)
