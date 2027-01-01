---
id: BE-01
story: S07.3
layer: be
status: done # todo | doing | done
depends_on: []
covers: [AC1, AC2, AC3, AC4, AC5, AC8]
updated: 2026-12-24
---

# BE-01 The shared hourly count

**Goal:** every question sent to the model is counted in one site-wide row per UTC hour, and a question over the limit gets 429 `ASSISTANT_BUSY` without reaching the model. **Contract:** [story.md](../story.md#api-contract)

## Files

- change `packages/shared/src/errors.ts` (`ASSISTANT_BUSY`)
- create `apps/api/src/modules/assistant/assistant-usage.entity.ts`, `assistant-usage.service.ts`, `hour-bucket.ts`
- create migration `apps/api/src/db/migrations/<timestamp>-CreateAssistantUsage.ts` and change `apps/api/src/db/migrations/index.ts`
- change `apps/api/src/modules/assistant/assistant.module.ts` (`forFeature([AssistantUsage])`) and `assistant.service.ts` (reserve before the loop)
- change `apps/api/src/common/config.ts` (`AI_HOURLY_LIMIT`) and `apps/api/test/unit/common/config.test.ts`
- change `.env.example` (`AI_HOURLY_LIMIT` with its default)
- create `apps/api/test/unit/modules/assistant/hour-bucket.test.ts` and `apps/api/test/assistant-limit.int.test.ts`

## Constraints

- Table `assistant_usage`: `hour_bucket timestamptz` primary key, `message_count integer NOT NULL` with a named CHECK `>= 1`, `created_at`, `updated_at`; no `id` (design "Data models"). Generating it needs the development database up to date and the user's approval; the user approves the file before `pnpm db:migrate`. `down` drops the table.
- I10 and E07-D5: one statement, after validation and before any model call, `INSERT … ON CONFLICT (hour_bucket) DO UPDATE … WHERE message_count < $limit RETURNING`, with bound values; no row → 429 `ASSISTANT_BUSY`. No transaction around the model call; no read-then-write.
- `hourBucket(now)` is pure; the service passes it the current time.
- Integration tests titled `S07.3 AC<n>`: their own app with `AI_HOURLY_LIMIT=2`; set the current and the previous hour's rows themselves (computed with `hourBucket`) so an hour boundary during the run can't break them; "not sent to the model" through a spy on `LlmProvider.complete`; AC5 with two simultaneous requests (`Promise.all`); AC8 the table's columns from `information_schema`.
- `pnpm qa:serve` must keep passing a shell `AI_HOURLY_LIMIT` through (it is not in `TEST_ENV`), so AC1 can be checked by hand.
- **Schema change: yes, migration `CreateAssistantUsage`** (needs the user's approval to generate and to run).

## Out of scope

Failures and the deadline (BE-02).

## Implementation notes

**Files changed:**

- packages/shared/src/errors.ts
- packages/shared/src/schemas/assistant.test.ts
- apps/api/src/common/config.ts
- apps/api/src/db/migrations/1798075035491-CreateAssistantUsage.ts
- apps/api/src/db/migrations/index.ts
- apps/api/src/modules/assistant/assistant-usage.entity.ts
- apps/api/src/modules/assistant/assistant-usage.service.ts
- apps/api/src/modules/assistant/hour-bucket.ts
- apps/api/src/modules/assistant/assistant.module.ts
- apps/api/src/modules/assistant/assistant.service.ts
- apps/api/test/assistant-limit.int.test.ts
- apps/api/test/unit/common/config.test.ts
- apps/api/test/unit/modules/assistant/hour-bucket.test.ts
- apps/api/test/unit/modules/assistant/assistant-stubs.ts
- apps/api/test/unit/modules/assistant/assistant.service.test.ts
- apps/api/test/unit/modules/assistant/fake-llm.provider.test.ts
- .env.example

**Differences from the ticket:**

- **The migration was written by hand, not generated.** `db:generate` connects to the development database, which this run was not allowed to touch. The file follows TypeORM's generated form for the entity (same column types, defaults and constraint names: `assistant_usage_pkey`, `assistant_usage_message_count_check`); `pnpm verify` runs it on `labsafe_test`. Once the user approves, a `typeorm migration:generate --check` (dry run) against the migrated development database should report no changes.
- `AssistantUsageService.reserve(now)` takes the current time and calls `hourBucket(now)` itself; it reads `AI_HOURLY_LIMIT` from `APP_CONFIG`, so `AssistantService` gets only the new service in its constructor. `AssistantService` passes `new Date()` and throws 429 `ASSISTANT_BUSY` when `reserve` returns false. The message is exported as `ASSISTANT_BUSY_MESSAGE` from `assistant.service.ts` for BE-02.
- The upsert also sets `updated_at = now()` on the update branch.
- The unit-test stubs gained `stubUsage()`; the two existing `new AssistantService(…)` calls in the unit tests pass it (no test changed otherwise). `config.test.ts` TC-7.3's expected defaults gained `AI_HOURLY_LIMIT: 100`.
- AC4's provider-failure case asserts only the count (the status mapping to 429 is BE-02). Tests that count from an empty hour wait for the next hour when under 10 s of the current one are left (the `beforeEach` of `assistant-limit.int.test.ts` has a 30 s time-out for that).
- `pnpm qa:serve` already spreads `process.env` under `TEST_ENV`, so a shell `AI_HOURLY_LIMIT` reaches the app; no change needed.
