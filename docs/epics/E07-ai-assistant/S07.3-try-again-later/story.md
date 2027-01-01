---
id: S07.3
epic: E07
title: Try again later
type: feature
status: done # draft | building | in-review | qa | done
covers: [R2, US5]
points: 5
updated: 2027-01-01
---

# S07.3 Try again later

| **Status** | see `status:` above |
| --- | --- |
| **Story points** | see `points:` above |
| **Epic criteria** | C9, C10, C11, C14 (only the hour's count is stored) |
| **Design** | [design.md](../design.md) |
| **UX/UI designs** | none |
| **Dependencies** | S07.1 (the endpoint and the screen's busy `alert`) |

## User story

As the lab's admin paying for the AI service, I want one shared hourly cap on assistant questions and an honest "try again later" when the cap is reached or the AI service fails, so that cost stays bounded and students keep using search and the safety pages.

## Acceptance criteria

- **AC1** Given `AI_HOURLY_LIMIT=2`, When two questions are asked in one hour and a third comes from another client (no cookie, another agent), Then the first two are answered and the third gets 429 `ASSISTANT_BUSY` "The assistant is busy. Try again later." and is not sent to the model; the screen shows that `alert` with no answer and no note.
  - By hand: `AI_HOURLY_LIMIT=2 pnpm qa:serve`, two questions in one browser, the third from a second browser, recorded in `qa.md`.
- **AC2** Given the previous clock hour reached the limit, When a question comes in the current hour, Then it is answered and counted in the current hour's row.
  - `hourBucket` gives the UTC start of the hour: 13:59:59.999 → 13:00, 14:00:00.000 → 14:00.
- **AC3** Given `AI_HOURLY_LIMIT` is not set, When the app starts, Then the limit is 100; When it is 0, negative, not a whole number or not a number, Then the start-up fails with one line naming `AI_HOURLY_LIMIT`.
- **AC4** Given a count of N for the hour, When a question is refused by the limit, is empty, only spaces or over 500 characters, Then the count stays N; When a question is sent to the model, Then it becomes N + 1 whatever the reply ("unknown" and a provider failure included).
- **AC5** Given one question is left in the hour, When two questions arrive at the same moment, Then exactly one is sent to the model and answered, the other gets 429 `ASSISTANT_BUSY`, and the count equals the limit.
- **AC6** Given the model fails (`[[fake:provider-error]]`), answers with its own rate limit (`[[fake:rate-limit]]`) or doesn't finish within `AI_TIMEOUT_MS` (`[[fake:slow]]`), When a question is asked, Then the reply is 429 `ASSISTANT_BUSY` "The assistant is busy. Try again later." with nothing from the provider in it, and the question is counted.
  - `AI_TIMEOUT_MS` defaults to 15 000 and covers the whole question (every model call); a bad value stops the start-up naming it.
  - A failure logs one line with the kind of failure, never the question, the answer or the key.
- **AC7** Given the model fails, When a student asks in the browser, Then "The assistant is busy. Try again later." is shown, and afterwards a search on `/` lists pages and a safety page opens.
- **AC8** Given questions were asked, When the database is inspected, Then `assistant_usage` holds only the hour and its count, and S07.1 AC11's scan still finds no question or answer text.

## Out of scope

- A count per visitor, showing what is left, a countdown, an admin view (epic "Out of scope").
- The real provider's own error shapes (S07.4 maps them to the same failure).

## API contract

- `ErrorCode` gains `ASSISTANT_BUSY` (`packages/shared/src/errors.ts`); message "The assistant is busy. Try again later."
- Settings: `AI_HOURLY_LIMIT` (whole number ≥ 1, default 100), `AI_TIMEOUT_MS` (whole number 100–60 000, default 15 000).

| Method | Path | Who may call | Request → Response | Errors |
| ------ | ---- | ------------ | ------------------ | ------ |
| POST | /api/assistant/ask | Public (same answer for everyone) | `AskAssistantRequest` → 200 `AssistantReply` | as S07.1, plus 429 `ASSISTANT_BUSY` (limit reached, provider failure, provider rate limit, time-out) |

## UI states

| Route | Loading | Empty | Error | Success |
| ----- | ------- | ----- | ----- | ------- |
| `/assistant` | as S07.1 | as S07.1 | `alert` "The assistant is busy. Try again later." for 429 `ASSISTANT_BUSY` (as for every failure) | as S07.1 |

## Approach

- **API:** `AssistantUsage` entity and `AssistantUsageService` in `assistant/`, `hour-bucket.ts`; `AssistantService` reserves before the loop and wraps every provider call in one deadline (E07-D5). Raw, bound SQL for the upsert through the repository's `query`, as I10 describes. Migration as `1795722427001-CreateDeletionRequests.ts` (generated, read line by line, added to `ALL_MIGRATIONS`).
- **Web:** no new code expected; the busy `alert` exists from S07.1 FE-01. A component test pins it to `ASSISTANT_BUSY`.
- **e2e:** `e2e/tests/assistant-busy.spec.ts`.

## Tickets

1. [BE-01 The shared hourly count](be/BE-01-hourly-count.md)
2. [BE-02 Provider failures and the deadline](be/BE-02-provider-failures.md)
3. [FE-01 "Try again later" in the browser](fe/FE-01-busy-journey.md)

## Known gaps

- ~~F1 [minor][be]: `apps/api/CLAUDE.md:19` and `:38` don't describe the hourly count (`AssistantUsageService`, `assistant_usage`, `hour-bucket.ts`), `AI_HOURLY_LIMIT`, `AI_TIMEOUT_MS` or `LlmUnavailableError` → 429 `ASSISTANT_BUSY`, nor `assistant_usage`'s entity exception (keyed by the hour, no `id`). The architect updates them at `/complete-epic`.~~ → fixed: closed by the architect's document updates at `/complete-epic` on 2027-01-01 (`apps/api/CLAUDE.md`, root `CLAUDE.md` Commands, design doc §9).

## Verification

**GREEN** · 2026-12-26 · architect review round 1 APPROVE ([review.md](review.md)); one minor finding, F1 (`apps/api/CLAUDE.md` doesn't describe S07.3 yet, for `/complete-epic`). `pnpm verify` passed (shared 254, API unit 230, web 629, integration 661, docs-check OK) and `pnpm e2e` gave 135 passed, 1 skipped (both reported by the main session). Every acceptance criterion has a passing test titled `S07.3 AC<n>`: `apps/api/test/assistant-limit.int.test.ts` (AC1, AC2, AC4, AC5, AC6, AC8, on an app with `AI_HOURLY_LIMIT=2` and one with `AI_TIMEOUT_MS=200`), `apps/api/test/unit/modules/assistant/hour-bucket.test.ts` (AC2), `apps/api/test/unit/common/config.test.ts` (AC3, AC6 settings), `apps/api/test/unit/modules/assistant/assistant.service.test.ts` and `fake-llm.provider.test.ts` (AC1, AC4, AC6), `apps/web/src/pages/assistant/AssistantPage.test.tsx` (AC1, AC7) and `e2e/tests/assistant-busy.spec.ts` at both widths (AC7). The migration `CreateAssistantUsage` matches the entity: the whole-schema check `S05.4 AC6` (`createSchemaBuilder().log()`) passes with `AssistantUsage` loaded. AC1 in two browsers is still the qa-engineer's by-hand check (`qa.md`).

## Changes
