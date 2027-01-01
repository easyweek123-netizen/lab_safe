---
id: BE-03
story: S07.1
layer: be
status: done # todo | doing | done
depends_on: [BE-01, BE-02]
covers: [AC2, AC3, AC5, AC6, AC7, AC10, AC11]
updated: 2026-12-23
---

# BE-03 The ask endpoint

**Goal:** anyone can `POST /api/assistant/ask` and get the reply of BE-02, with every test on the stand-in model and no network. **Contract:** [story.md](../story.md#api-contract)

## Files

- create `apps/api/src/modules/assistant/assistant.controller.ts`
- change `apps/api/src/modules/assistant/assistant.module.ts` (the controller; `LLM_PROVIDER` as a factory on `AI_PROVIDER`)
- change `apps/api/src/common/config.ts` (`AI_PROVIDER`: only `fake` for now, default `fake`) and `apps/api/test/unit/common/config.test.ts`
- change `apps/api/vitest.int.config.mts` (`AI_PROVIDER: 'fake'` in its `env`)
- change `e2e/test-env.ts` (`AI_PROVIDER: 'fake'` in `TEST_ENV`; no `AI_HOURLY_LIMIT`)
- change `.env.example` (`AI_PROVIDER=fake` with one comment line)
- create `apps/api/test/assistant.int.test.ts`
- change `apps/api/CLAUDE.md` (the `assistant` module in "Modules")

## Constraints

- Thin `@Public()` controller as `instruments.controller.ts`: `@Post('ask')`, `@HttpCode(200)`, body through `new ZodValidationPipe(AskAssistantRequest)`, one service call; it never reads `@CurrentUser()`.
- Configuration only through `APP_CONFIG`; the factory picks the fake for `fake` (S07.4 adds the other value).
- Integration tests titled `S07.1 AC<n>`, through Supertest on `createTestApp()` with pages from `publishPage`:
  - AC2, AC3 the two replies; AC5 `[[fake:cite=…]]` with an unread published slug, a pending page's id, a deleted page's slug and an unknown slug, plus `no-answer` and `loop`; AC6 `markup` returned unchanged.
  - AC7 empty, only spaces, 501 characters after trimming, missing and non-text `question` → 400 `fields: question`; 500 characters with spaces around → 200.
  - AC10 identical bodies for anonymous, pending, rejected, contributor and admin; another `Origin` and a `text/plain` body → 403.
  - AC11 no `Set-Cookie`; after asking with a unique token, a scan of every `public` table (text and JSON columns) finds neither the token nor the answer.
- Schema change: no.

## Out of scope

The screen (FE-01); the limit and failures (S07.3).

## Implementation notes

**Files changed:**

- apps/api/src/modules/assistant/assistant.controller.ts
- apps/api/src/modules/assistant/assistant.module.ts
- apps/api/src/common/config.ts
- apps/api/test/unit/common/config.test.ts
- apps/api/vitest.int.config.mts
- e2e/test-env.ts
- .env.example
- apps/api/test/assistant.int.test.ts
- apps/api/CLAUDE.md

**Differences from the ticket:**

- `LLM_PROVIDER` is `useFactory: createLlmProvider` with `inject: [APP_CONFIG]`; the function sits in `assistant.module.ts` (a `switch` on `AI_PROVIDER` with one case). `AI_PROVIDER` is `z.enum(['fake'])`, default `fake`, refused otherwise with "must be fake".
- The design says `fake` is refused when `NODE_ENV=production`. Not done here: with `fake` the only value, refusing it would stop every production start-up. It belongs with S07.4, which adds `openai-compatible`.
- The two TC-7.3 config tests compare the whole config with `toEqual`, so they now also expect `AI_PROVIDER: 'fake'` (the assertion is not loosened).
- The AC11 scan reads each `public` table's whole row as text (`strpos(t::text, $1)`), which covers every text and JSON column. A control check shows the scan does find a stored slug. The same test captures `process.stdout` and `process.stderr` while asking, and checks that neither the token nor the answer is written to them (AC11 "no log line").
- Extra tests: the `[[fake:cite=<read slug>]]` control case (answered), `null` as `question` (400), the model is never called for a refused request, and the trimmed question is what the model gets. AC5 `loop` also checks the 4 calls, the forced `give_answer` and the 3 skipped results.
- `e2e/test-env.ts`, `.env.example` and `apps/api/CLAUDE.md` are outside `apps/api/` code, but the ticket lists them, so they are changed.
