---
id: BE-03
story: S07.4
layer: be
status: done # todo | doing | done
depends_on: [BE-02]
covers: [AC6, AC7]
updated: 2026-12-27
---

# BE-03 pnpm eval:assistant

**Goal:** one command asks the real model the 20 fixed M6 questions on a fresh test copy, prints every reply and the three scores, and fails when a target is missed. **Contract:** [story.md](../story.md#api-contract)

## Files

- create `e2e/eval-assistant.ts` (key check, start the test copy with the real model through `test-server.ts`, both seeds, the published slugs, the questions, the report, stop)
- create `e2e/helpers/assistant-eval-questions.ts` (the 20 questions, each with its expected slug or "none")
- create `e2e/helpers/assistant-eval-report.ts` (pure: score and format the replies)
- create `e2e/tests/assistant-eval-report.spec.ts` (fixture replies, no browser, no server)
- change `package.json` (`eval:assistant`: the key check, then build, `test:db:prepare`, the script)

## Constraints

- The questions and the scoring exactly as story AC7; question 1 is C2's; the unanswerable ones use the assistant seed's exported tokens.
- Questions go through `POST /api/assistant/ask` on the test copy, so the limit, the deadline and the source check are the real ones.
- Pacing as design open question B; the server is stopped on success, failure and Ctrl+C; exit 0 only when the three targets are met.
- Never print the key; print nothing from `.env` but the model's name.
- The spec titled `S07.4 AC7` covers: an answered reply with the expected link among others (pass), without it (fail), "I don't know" with no link (pass), a busy reply after its retries (fail), a link outside the published slugs (counted), and the exit decision. `S07.4 AC6` checks the refusal message through `real-ai-env.ts` with a temporary file.
- Schema change: no.

## Out of scope

Running it with the real key: the qa-engineer or the user does that once (story AC8).

## Implementation notes

**Files changed:**

- e2e/eval-assistant.ts
- e2e/helpers/assistant-eval-questions.ts
- e2e/helpers/assistant-eval-report.ts
- e2e/tests/assistant-eval-report.spec.ts
- package.json

**Differences from the ticket:**

- Each question holds its expected page's **name** (`expectedPage`, or `null` for "none"), not its slug. `withExpectedSlugs` finds the slug by the exact name in `GET /api/instruments` before the run, so a slug suffix can never make a question wrong; a missing page stops the run with "No published page is named …; run both seeds.".
- The pacing loop (`askAll`: 30 s between questions, at most two retries of a busy reply 60 s apart, each printed as "Question <n> was busy: retry <r> of 2 in 60 s.") is in `assistant-eval-report.ts` with the asking, waiting and printing passed in, so the spec drives it with fixture replies and no clock. The report module has no network, file or clock of its own.
- An answerable question with the expected link fails if it also links to a page outside the published slugs (that link is counted too): the story allows only other published links.
- Each question's block also prints `Expected: <slug>` or `Expected: I don't know`; the summary ends with "M6 targets met." or "M6 targets missed.". Blocks are printed as each question finishes, so the 10–15 minute run shows progress; the scores come last.
- A reply that is neither 200 (answered or unknown) nor 429 `ASSISTANT_BUSY`, or a 200 body that cannot be read, stops the run with exit 1 and names the status and code: it is a fault of the test copy, not a reply to score. Ctrl+C prints "Stopped; no score is recorded.", stops the test copy and exits 130.
- The only line from `.env` printed is `Model: <AI_MODEL>` (or the server's default `openai/gpt-oss-120b` when `.env` has none).
- The 5 unanswerable questions are all about the assistant seed's hidden versions (pending new, rejected new, pending update, rejected update, deleted), above the story's "at least 3".
- Not run with a real key (story AC8 is the qa-engineer's, after the user's approval). The spec runs in Playwright's `desktop` and `mobile` projects like every spec, so it runs twice, as `real-ai-env.spec.ts` does.
- `pnpm e2e` was run once (2026-12-27): every `assistant-eval-report.spec.ts` test passed in both projects; 4 unrelated login journeys (`sign-up-review`, `suggest-update`, `update-journey`, mobile) timed out while the machine was heavily loaded (load average above 100, single tests taking 15+ minutes). `pnpm verify` failed twice for the same reason (time-outs in untouched tests) and passed on the third run.
