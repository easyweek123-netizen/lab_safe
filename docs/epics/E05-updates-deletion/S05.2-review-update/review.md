# Review: S05.2

<!-- architect. blocker: an acceptance criterion broken, a refused role gets in, data lost or leaked, a test weakened.
     major: a named rule, edge case or screen state wrong, or a criterion without a real test.
     minor: anything else; it becomes a known gap. -->

## Round 1 · 2026-11-26 · verdict: APPROVE

`pnpm verify`: ✅ (shared 193, API unit 141, web 427, integration 478, docs-check OK) · `pnpm e2e`: ✅ 86 passed (FE-03)

All eleven criteria are built as written and each has a real test titled `S05.2 AC<n>`: API AC1, AC3–AC9 in `update-review.int.test.ts`, AC2 in `review-queue.int.test.ts` and the shared schema test; web AC2, AC7, AC10 in `ReviewSubmissionPage.test.tsx`; the browser journeys AC1–AC5, AC7, AC8, AC10, AC11 in `update-journey.spec.ts` at both widths. No endpoint was added; the AC9 matrix refuses anonymous 401 and pending, rejected, another contributor and the update's author 403 on the queue, preview, approve and reject, with nothing changed and no content returned. `read` stays one query and returns only the slug (the extra `instrument.id` is selected for TypeORM, not returned). Nothing is built beyond the story; the differences are in the tickets' notes.

The two FE-02 differences asked about:

- `networkMode: 'always'` on `useReviewSubmission` is accepted. AC10 needs an offline reload to fail and say so; with TanStack's default `'online'` the refetch pauses at "Loading…" and AC10 cannot pass (proven by the component test with `onlineManager` and the e2e with `context.setOffline`). `'offlineFirst'` would also pause the retry. Editing `review.ts` outside the file list is recorded in the notes and the page list. The side effect, a first offline load showing the E04 error state "Couldn't load this page, try again." with Retry instead of an endless "Loading…", is one of the page's defined states (story "UI states": error as E04) and no criterion or design rule asks for waiting; a failed background refresh still keeps the preview (E03-D7, tested).
- Hiding "Submitted by <name> on <date>" while reloading and after a failed reload is accepted and is the better reading of AC10 ("the old preview is never shown as the current one") and the design's "no stale preview": the line comes from the old version's data and a save after a rejection changes its date (AC5).

- F1 [minor][fe] `apps/web/src/api/review.ts:42`: with `networkMode: 'always'` TanStack also defaults `refetchOnReconnect` to false for this query, so a preview that failed to load offline no longer loads by itself when the connection returns (the admin must press Retry), and a loaded preview is not refreshed on reconnect; neither is recorded in FE-02's notes or the page list. Fix: set `refetchOnReconnect: true` on `useReviewSubmission` to keep E04's behaviour, or record it as a known gap.

Where to look first: `apps/web/src/pages/admin-review-submission/ReviewSubmissionPage.tsx` (the reload state and what it hides), `apps/web/src/api/review.ts` (`networkMode` and the approve invalidation), `e2e/tests/update-journey.spec.ts` (the journey and the offline reload)
