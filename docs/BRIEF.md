---
generated: 2027-01-01
---

# Brief

- Board: E01 ✅ · E02 ✅ · E03 ✅ · E04 ✅ · E05 ✅ · E06 ✅ · E07 ✅ (accepted GREEN 2027-01-01, C15 and M6 waived by you; not yet committed or merged) · E08 planned
- MUST requirements accepted: 26 / 26. E07 added US5, R2 and R1.
- Metrics: M1 (p95 611 ms), M2 (p95 297 ms) and M5 (Lighthouse 100) are met. M3 was 0 leaks in E03–E07. **M6 is measured only in part:** 15/15, 2/5 with 3 questions never asked, 0 unapproved links. M4 is not measured yet. M3, M4 and M6 are due at release (E08).

## Next

1. **You: revoke the Groq key at Groq.** It was written into `.env.example`, a tracked file, on 2026-12-28 and emptied on 2027-01-01 before any commit. Put the new key only in `.env`.
2. **You:** review the E07 working tree, then commit, push and merge `epic/E07-ai-assistant` into master. Check that `.env.example` has `AI_API_KEY=` empty before you commit. Migration `CreateAssistantUsage` is already run on the development database.
3. **Your proposed next step, which needs a requirement change: a "Look and feel" epic before E08**, based on [UX research](research/ux-research.md). Your decisions:
   - direction C (lab-safety branded: neutral base, teal actions, hazard colours only for hazards, prominent pictograms);
   - Tailwind plus our own components, with React Aria only for dialogs and menus;
   - self-hosted Inter;
   - no dark mode;
   - every screen, most-used first.

   The PRD doesn't require a visual redesign today, and the epic list is frozen. So nothing is recorded yet. When you confirm, the product-manager records:
   - the new requirement in PRD §4, with its wording and a §9 line;
   - the new epic in [epics](epics/README.md), before deployment, with deployment depending on it.

   Then branch, and `/design-epic` for the new epic. It must keep everything already accepted: 375 px with no sideways scrolling (NFR2), Lighthouse ≥ 90 and hazards never by colour alone (NFR3), the M1 and M2 times, no outside font or tracking (NFR5), and the texts the tests use.
4. **If you don't confirm step 3:** `git switch -c epic/E08-deployment`, then `/design-epic E08`, the next epic in the frozen order. E08 must also:
   - run the full M6 eval: about 60–80 requests on a fresh daily Groq limit, not on a demo day;
   - run the final M3 check and the M4 query;
   - measure M1, M2 and M5 again;
   - close S02.2 F2 and F3;
   - seed the demo data and the real lab rooms.
5. **Waiting on your decision (nothing next depends on them):**
   - the wording of three frozen criteria (S07.2 AC1 sub-bullet, S07.2 AC5, S07.4 AC7; proposals in the [E07 Verification](epics/E07-ai-assistant/epic.md#verification));
   - E05 [open questions](epics/E05-updates-deletion/epic.md#open-questions) 1, 2, 4 and 12;
   - S03.1 AC17;
   - S03.3 F1.

## Known gaps worth fixing

- **In E08, S07.4 B2 (M6):** the one counted eval ran out of Groq's daily limit after 17 questions. The real model was never asked about a pending update, a rejected update or a deleted page. Leaks there are ruled out by R1's tests. Whether the model says "I don't know" to them is not measured.
- **Before the first public start, S02.2 F2 and F3:** the example bootstrap password in `.env.example`, and the first sign-up with the bootstrap email becomes admin.
- **S07.2 F1:** a flaky E04 unit test (`ReviewSubmissionPage.test.tsx:263`) makes `pnpm verify` fail now and then. It's cheap to fix and saves reruns.
- **Low priority:**
  - S07.4 F1 (a misleading eval start-up message);
  - S05.2 F1 (the admin preview doesn't refresh after reconnecting);
  - S02.2 F4 and S03.1 F2, kept by your decision;
  - the small items in earlier acceptance-log entries (S05.3 F1, B1; S05.4 F2; S04.x; S03.2; S02.x).

## Risks

- **Demo capacity.** The free Groq key allows about 25–33 assistant questions a day for all users together. The default hourly limit of 100 is far above that. The M6 run and the demo share the same daily quota. Decide in E08: set `AI_HOURLY_LIMIT` to what the key can carry, use a second key or a paid tier, and don't run the eval on the demo day.
- **Wrong AI safety advice (PRD §7).** M6 is only partly measured. Until the full run, the mitigations are the structural ones: the model only sees approved pages, every answer has a link or is "I don't know", and the "check the page" note is always shown.
- **Secrets.** A real key reached a tracked file once. Keep keys only in `.env` and in the host's settings (E08).
- **A visual redesign can break what is accepted.** If you confirm step 3, the existing 375 px, accessibility and speed tests must stay green. Keep the scope to your listed decisions.
- **The demo needs data and real rooms.** The development database isn't seeded, and the lab rooms are still placeholders (PRD §7).
- **`pnpm verify` can fail on a busy machine** (Vitest workers timing out, and S07.2 F1). Rerun it before reading it as a failure.
