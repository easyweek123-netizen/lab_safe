---
generated: 2026-12-23
---

# Brief

- Board: E01 ✅ · E02 ✅ · E03 ✅ · E04 ✅ · E05 ✅ · E06 ✅ (accepted GREEN 2026-12-23, not yet committed or merged) · E07–E08 planned
- MUST requirements accepted: 23 / 26 (NFR6, NFR2, US6, US10, US14, NFR5, US7, R3, R4, R5, US3, US4, US9, US11, US12, NFR4, US8, US13, R6, US1, US2, NFR1, NFR3). Open: US5, R2 (E07) and R1 (partly met; only the assistant is left).
- Metrics met: M1 (p95 611 ms), M2 (p95 297 ms), M5 (Lighthouse 100 / 100). M3 0 leaks so far, assistant still to come. M4 and M6 not measured yet.

## Next

1. **You:** review the E06 working tree, then commit, push and merge `epic/E06-search-filters` into master. All E06 work is uncommitted. E06 has no migration and does not change the development database.
2. `git switch -c epic/E07-ai-assistant`, then `/design-epic E07`: AI safety assistant (US5, R2). It is next in the frozen delivery order and holds the last 3 open MUST requirements. E08 (deployment) depends on it. It must also close obligations from earlier epics:
   - **R1 and M3:** the assistant never uses a pending or rejected page, text that exists only in a pending or rejected update, or a deleted page. Test it as E06 tested search (a pending update of a live page, a rejected update, a deleted page). R1 is accepted when E07 shows 0 leaks.
   - **US13:** after deletion, "the assistant no longer uses it". Prove it against a deleted page.
   - **M6:** 20 scripted questions (15 answered by the pages, 5 not). Target: at least 14 of 15 cite the right approved page, 5 of 5 answer "I don't know", 0 cite an unapproved page. Record the result in `qa.md`.
   - The 50 test pages E06 seeds for `pnpm e2e` and `pnpm qa:serve` can be the M6 data.
3. **You, waiting on your decision (nothing in E07 depends on them):**
   - E05 [open questions](epics/E05-updates-deletion/epic.md#open-questions) 1 (only the page's author can suggest an update, so a page whose author left can only be deleted and rewritten. Should admins also suggest updates?), 2 (a renamed page keeps its address), 4 (when an admin deletes a page, its author's pending update leaves "My submissions" with no explanation) and 12 (only the page's author can request deletion. Should other contributors too?). The app follows the chosen option in each. Question 6 is answered: the search page with nothing typed lists every published page, with "Delete page" for admins.
   - S03.1 AC17's two texts ("…submit again" to E04 C18's "try again" wording) and S03.3 F1 (AC3's wording; rewording proposed in the [E03 Verification](epics/E03-write-submit-page/epic.md#verification)).

## Known gaps worth fixing

- **Before E08 (deployment): S02.2 F2 and F3.** `.env.example` has active `BOOTSTRAP_ADMIN_*` lines with an example password, and if no admin exists yet, whoever first signs up with the configured bootstrap email becomes admin on the next start. Set real bootstrap settings before the first public start.
- **S05.2 F1:** the admin preview doesn't refresh by itself when the connection returns; the admin presses Retry. Low priority.
- **Kept by your decision (E06 open question 9):** S02.2 F4 (keyboard focus lost after a failed approve or reject of a sign-up), S03.1 F2 (the error summary would skip an error on a hazard's type; the form can't produce one today).
- **Small things, low priority:** S05.3 F1 (a delete racing a hand-written save that reuses the deleted page's photo can give one 500; data stays whole), S05.3 B1 (a harmless console 404 after deleting), S05.4 F2 and S04.2 F1 (stale code comments), S04.1 F1 (an unused label helper), S04.1 B1 (an unknown preview id shows "Loading…" for about 1 s), S04.3 B1 (an old confirmation on `/contribute` survives a reload), the S03.2 QA observation ("Edit safety page" shows briefly while loading a page that isn't yours), S02.1 F2 (a failed logout shows no message), the S02.2 QA observation (a rejected account still sees the "Contributor area" link), S02.3 F1 (a concurrent promotion can wrongly refuse a self-demotion; it fails safe), S02.3 B1 (a 403 in the console after removing your own admin role).
- E06 left no gaps. It fixed S04.4 F1, S04.4 F2, S05.3 B2 and S05.1 F2.

## Risks

- **Wrong AI safety advice (PRD §7).** The assistant is the only feature that could tell a student something no admin approved. Keep it to answers from approved pages, with a citation and the "check the page" note, and measure M6 before accepting E07.
- **R1, M3 and US13 now depend only on E07.** If the assistant uses a pending update or a deleted page, R1 isn't met and US13 is no longer met.
- **AI cost and availability.** R2 (one shared hourly limit, default 100) caps cost; search keeps working without the assistant. Decide which AI provider and key to use early in `/design-epic E07`, since the key must stay out of the repository.
- **The demo needs data and real rooms.** The development database isn't seeded (E06 seeds only the test copy), and lab rooms are still placeholders (PRD §7 open question). Plan both before the demo, at the latest in E08.
- **`pnpm verify` can fail on a busy machine** when Vitest workers time out while starting. Rerun it before reading it as a failure.
- **3 MUST requirements are still open** (US5, R1, R2), all in E07. Keep E07 to the PRD and nothing more.
