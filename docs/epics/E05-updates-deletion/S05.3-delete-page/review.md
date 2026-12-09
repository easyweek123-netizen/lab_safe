# Review: S05.3

<!-- architect. blocker: an acceptance criterion broken, a refused role gets in, data lost or leaked, a test weakened.
     major: a named rule, edge case or screen state wrong, or a criterion without a real test.
     minor: anything else; it becomes a known gap. -->

## Round 1 · 2026-11-26 · verdict: APPROVE

`pnpm verify`: ✅ (shared 195, API unit 141, web 459, integration 497, docs-check OK); `pnpm e2e`: ✅ 90 passed (FE-02 report)

Every criterion AC1–AC9 is built as written and has a real `S05.3 AC<n>` test: the API tests cover the full refusal matrix with "nothing deleted" snapshots, the 404s for every reader and all three photos, the shared photo kept, the delete-and-approve race over 5 rounds, the delete-and-suggest race and two admins at once; the web tests cover the button for each role and while `me` loads or fails, focus, Escape, "Deleting…", every AC7 text and both landing paths; the e2e journey runs both AC9 flows at both widths. The transaction follows E05-D6 (revisions, then instrument), reads what it removes after the instrument lock, has no query in a loop and logs ids only.

The two questions:

- **BE-01's race (delete against the author saving another page with a photo the deleted page showed): minor.** No acceptance criterion covers it (AC5's "no 500" is about the delete and an approval of the page's own update, which is serialized and tested). The browser can't cause it: the new-page form uploads a fresh photo, the edit form keeps its own revision's photo, and the suggest form keeps the live photo of the same page, which the instrument lock already serializes. It needs a hand-written request that puts page A's photo on page B, at the same moment as A's delete. The worst result is one 500 and one rolled-back transaction: the foreign key keeps the data whole, nothing leaks, and a retry gets a clean answer (the delete succeeds, or the author gets the usual photo 400). A known gap, see F1.
- **FE-02's `submitFailureMessage` 404 mapping: acceptable, no finding.** On the suggest form a 404 means the page was deleted or unpublished after it loaded, so the text is right there too. `POST /submissions` has no 404 path, so the new-page form never shows it. Before, a 404 showed "Something went wrong on our side… try again", which a retry can never fix. The difference is in FE-02's notes. At `/complete-epic` the S05.3 "UI states" and the `/contribute/suggest-update/:slug` row in `apps/web/CLAUDE.md` should name it.

- F1 [minor][be] `apps/api/src/modules/review/instrument-deletion.service.ts:80`: the photo delete decides "no remaining revision shows it" with `NOT EXISTS` in the same statement, and `PhotosService.isOwnedBy` (`apps/api/src/modules/photos/photos.service.ts:103`) doesn't lock the photo. So an author's transaction that is putting the photo on another page at the same moment fails, or makes the delete fail, on `instrument_revisions_photo_id_fkey` (500). Locking in `isOwnedBy` alone isn't enough. Fix (later, as a known gap): `isOwnedBy` reads the photo `FOR SHARE` inside the caller's transaction, and the delete locks the candidate photos `FOR UPDATE` in one statement before it runs the `NOT EXISTS` delete as a separate statement, so that statement sees the other page's committed revision. No lock cycle with E05-D6.
- F2 [minor][fe] `apps/web/CLAUDE.md:20`: the `/admin/review` row doesn't list S05.3 (the "<name> was deleted." confirmation with no "Open the public page", because `publicPath` is null). Fix: add it at `/complete-epic`. → fixed at `/complete-epic`: the `/admin/review` row now gives "<name> was deleted.".

Where to look first: `apps/api/src/modules/review/instrument-deletion.service.ts` (the lock order and what is removed), `apps/api/test/delete-page.int.test.ts` (the refusal matrix and the races), `apps/web/src/components/DeletePageConfirmation.tsx` (focus, busy and failure states)
