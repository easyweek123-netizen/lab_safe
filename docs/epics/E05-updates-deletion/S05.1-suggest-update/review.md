# Review: S05.1

<!-- architect. blocker: an acceptance criterion broken, a refused role gets in, data lost or leaked, a test weakened.
     major: a named rule, edge case or screen state wrong, or a criterion without a real test.
     minor: anything else; it becomes a known gap. -->

## Round 1 · 2026-11-26 · verdict: CHANGES

`pnpm verify`: ✅ (exit 0: shared 188, API unit 141, web 411, integration 448, docs-check OK). `pnpm e2e`: 76 passed (FE-03). Migration `AddOneOpenUpdateIndex` ran on the development database with the user's approval; it matches the entity (schema-builder test) and its `down` drops the index.

- F1 [major][fe] `e2e/tests/review-queue.spec.ts:79`: AC11 asks that every browser photo check fail if the image did not load, "the existing E04 specs included (C19, S04.1 F2)". S04.1 F2 is exactly this line, and it still only checks `toBeVisible()`, which a broken image with alt text passes. FE-03 left it out because the admin preview isn't a public page, but the preview shows the page exactly as the public page does, and the story cites F2 by name. Fix: use `expectPhotoLoaded` on the preview's photo here, then tick S04.1 F2 in its review with a pointer to this story. → fixed: `review-queue.spec.ts:79` now uses `expectPhotoLoaded`; S04.1 F2 ticked in its review; `pnpm e2e` 76 passed.
- F2 [minor][fe] `e2e/tests/suggest-update.spec.ts:160`: AC1 says the public page has no "Suggest an update", for anonymous, pending and rejected visitors too. Nothing was added to the public page, so this holds, but no test asserts it. Fix: assert that the visitor's public page has no "Suggest an update" link (here, and for a pending or rejected account in `SafetyPagePage.test.tsx`).
- F3 [minor][be] `apps/api/CLAUDE.md:51`: the Tests line lists the page helpers as `validPage`, `insertPhoto`, `firstLabRoomId`, but BE-02 added `publishPage(app, author, adminCookie, overrides)`, which S05.2 to S05.4 will reuse. Fix: name it there. → fixed at `/complete-epic`: `apps/api/CLAUDE.md` now names `publishPage`.

Judged on request:

- **`publish.spec.ts` "S04.2 AC15 AC5" (FE-03): a correct update, not a weakened test.** The old `toHaveCount(1)` made sure that nothing on the approved row offers an edit (S04.2 AC10, "nothing offers to edit it"). The new version asserts exactly two links, the name to `/instruments/<slug>` and "Suggest an update" to `/contribute/suggest-update/<slug>`, both by name and address. A third link, or an edit link in place of either, still fails. "Suggest an update" makes a new `UPDATE` revision and never edits the approved one, so S04.2 AC10 still holds. The check is still exact, it follows a behaviour S05.1 AC1 requires, and the change is recorded in FE-03's notes.
- **FE-02 keeps "Your account can't submit pages." for a 403 on submit: acceptable.** AC10 names 403 among the failures that show "the form's failure messages of S03.1 AC17", and that text is the S03.1 AC17 message for 403. AC7's "Only the page's author can suggest an update." is a page state: the page shows it with no form, and `SuggestUpdatePage.test.tsx` tests it for a second contributor, an admin who didn't post the page, and an older approved row. The server sends that text too (integration-tested). In this story the author's open form can't get the not-author 403, because `created_by` never changes. The 403s it can get are a demoted (pending or rejected) account and a foreign origin, and "Your account can't submit pages." fits both. Recorded in FE-02's notes. To keep in mind for S05.3: once a deleted page's address can be reused, a stale open form may meet a 404, which shows the generic failure text.

Also checked, no finding:

- AC1 to AC11 each have tests titled `S05.1 AC<n>` that really test them, at the levels the tickets name.
- The route is `@Contributor()`. Every refused role has a test with nothing stored: anonymous 401; pending and rejected 403; a second contributor and an admin who didn't post the page 403 `FORBIDDEN` with the message; unknown and unpublished slugs 404; a long slug 400; a foreign `Origin` 403.
- `suggestUpdate` follows the design's sequence in one transaction under `FOR UPDATE`, and never writes `slug` or `published_revision_id`. The 23505 from the index maps to 409 (unit test). Two requests at once give one 201 and one 409.
- `listMine` is still one query. The shared contract is used on both sides, and the logs hold ids only.
- The suggest page fills the form once and keeps it through a background refresh (E03-D7 pattern). Every state in AC10 has a test.

Where to look first: `e2e/tests/review-queue.spec.ts` (F1), `e2e/tests/suggest-update.spec.ts` (F2)

## Round 2 · 2026-11-26 · verdict: APPROVE

`pnpm verify`: ✅ (exit 0, docs-check OK, 144 docs). `pnpm e2e`: 76 passed.

- F1 checked, fixed: `e2e/tests/review-queue.spec.ts:81` now checks the preview's photo with `expectPhotoLoaded` (visible and `naturalWidth > 0`), imported from `e2e/helpers/review.ts`. Nothing else in the spec changed. S04.1 F2 is ticked in its review with a pointer here.
- F2, F3 (minor) stay open as known gaps.

Where to look first: `e2e/tests/review-queue.spec.ts` (F1)
