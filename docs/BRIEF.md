---
generated: 2026-12-09
---

# Brief

- Board: E01 ✅ · E02 ✅ · E03 ✅ · E04 ✅ · E05 ✅ (accepted GREEN 2026-12-09, not yet committed or merged) · E06–E08 planned
- MUST requirements accepted: 19 / 26 (NFR6, NFR2, US6, US10, US14, NFR5, US7, R3, R4, R5, US3, US4, US9, US11, US12, NFR4, US8, US13, R6; R1 partly met and not counted yet)

## Next

1. **You:** review the E05 working tree, then commit, push and merge `epic/E05-updates-deletion` into master. All E05 work is uncommitted; the migrations `1795702553949-AddOneOpenUpdateIndex` and `1795722427001-CreateDeletionRequests` have already run on the development database.
2. **You, waiting on your decision: five E05 readings** (the app follows the chosen option in each; details in the [E05 open questions](epics/E05-updates-deletion/epic.md#open-questions)):
   - Q1: only the page's author can suggest an update, so if the author leaves, a wrong page can only be deleted and rewritten. Should admins also suggest updates to any page?
   - Q2: a renamed page keeps its address. Confirm, or ask for a new address from the new name.
   - Q4: when an admin deletes a page directly, its author's pending update just disappears from "My submissions", with no explanation. Confirm.
   - Q6: admins delete from the public page, their own rows and deletion requests, and E06 adds "Delete page" to each search result row. Did you want a separate admin list of all published pages? That would be a new screen.
   - Q12: only the page's author can request deletion. Should other contributors be able to as well?
3. **You, still waiting from E03: S03.1 AC17's two texts** ("…submit again" → the C18 "try again" wording) and **S03.3 F1** (AC3's wording, proposed rewording in the [E03 Verification](epics/E03-write-submit-page/epic.md#verification)). Nothing depends on them.
4. `git switch -c epic/E06-search-filters`, then `/design-epic E06`: Search and filters (US1, US2, NFR1, NFR3, NFR2). It is next in the frozen delivery order and carries the user's own goal, "find a safety page under 3 seconds" (M1, M2), which is still unmeasured; until it exists, a student reaches a page only by its address. It also closes obligations from earlier epics:
   - **R1 and M3:** search must never find text that exists only in a pending or rejected update, or any deleted page. E05 made both cases exist; test against them.
   - **US13:** a deleted page is gone from search, and each search result row shows "Delete page" for admins (E05 open question 6).
   - **NFR3 and M5:** accepted in E06, so fix the keyboard and screen-reader gaps below first.
   - **NFR2:** the final 375 px check.

## Known gaps worth fixing

- **Inside E06, because NFR3 (accessibility) is accepted there:** S04.4 F1 (focus leaves "Change photo" during an upload), S04.4 F2 (a photo message can be announced twice by a screen reader), S05.3 B2 (Escape closes the delete confirmation only while focus is inside it).
- **S05.1 F2:** no test proves the public page has no "Suggest an update". Small; add it when E06 touches the public-page tests.
- **S05.2 F1:** the admin preview doesn't refresh by itself when the connection returns; the admin presses Retry. Low priority.
- **S02.2 F2 and F3, before E08 (deployment):** `.env.example` has active `BOOTSTRAP_ADMIN_*` lines with an example password, and if no admin exists yet, whoever first signs up with the configured bootstrap email becomes admin on the next start. Set real bootstrap settings before the first public start.
- **Small things, low priority:** S05.3 F1 (a delete racing a hand-written save that reuses the deleted page's photo can give one 500; the browser can't cause it and data stays whole), S05.3 B1 (a harmless console 404 after deleting), S05.4 F2 (a stale code comment), S04.1 F1 (an unused label helper), S04.1 B1 (an unknown preview id shows "Loading…" for about 1 s), S04.2 F1 (an out-of-date code comment), S04.3 B1 (an old confirmation on `/contribute` survives a reload), S03.1 F2 (the error summary would skip an error on a hazard's type; the form can't produce one today), the S03.2 QA observation ("Edit safety page" shows briefly while loading a page that isn't yours), S02.1 F2 (a failed logout shows no message), S02.2 F4 (keyboard focus lost after a failed approve or reject of a sign-up), the S02.2 QA observation (a rejected account still sees the "Contributor area" link), S02.3 F1 (a concurrent promotion can wrongly refuse a self-demotion; it fails safe), S02.3 B1 (a 403 in the console after removing your own admin role).

## Risks

- **The 3-second goal (NFR1, M1, M2) is still unmeasured.** It is the user's own goal and comes only with E06, measured with at least 50 seeded pages. If search misses it, everything after E06 waits.
- **R1 and M3 (0 leaks) are not done yet.** E04 and E05 proved the page address, the API and the photo addresses for pending, rejected and updated pages, deletion requests and deleted pages. E06 (search) and E07 (assistant) must prove the same against a pending update of a live page and a deleted page. R1 is accepted only when both have.
- **US13 depends on E06 and E07 too.** It is accepted because search and the assistant don't exist yet; if E06 or E07 shows a deleted page, it is no longer met.
- **A page whose author has left can't be corrected** (E05 open question 1), only deleted and rewritten. Decide before the demo whether admins need to suggest updates.
- **Lab rooms are still placeholders** (PRD §7 open question). Replace them with the real rooms before the demo.
- **7 MUST requirements are still open** (US1, US2, US5, R1, R2, NFR1, NFR3), across E06 and E07, before deployment (E08). Keep E06 to the PRD and nothing more.
