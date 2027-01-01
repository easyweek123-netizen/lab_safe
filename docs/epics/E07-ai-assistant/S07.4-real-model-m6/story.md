---
id: S07.4
epic: E07
title: The real model, measured
type: feature
status: done # draft | building | in-review | qa | done
covers: [US5]
points: 5
updated: 2027-01-01
---

# S07.4 The real model, measured

| **Status** | see `status:` above |
| --- | --- |
| **Story points** | see `points:` above |
| **Epic criteria** | C2, C15, C16 (no key, no network) |
| **Design** | [design.md](../design.md) |
| **UX/UI designs** | none |
| **Dependencies** | S07.3 (the real model is only ever called behind the hourly limit and the deadline) |

## User story

As the course team, I want the assistant to run on the open-weight model with the user's own key, and a fixed 20-question check of how well it sticks to the approved pages, so that we know the answers are grounded before anyone relies on them (M6).

## Acceptance criteria

- **AC1** Given the settings, When `AI_PROVIDER` is not set, Then the stand-in model is used; When it is `openai-compatible` without `AI_API_KEY`, Then the start-up fails with one line naming `AI_API_KEY` and printing no value; When `NODE_ENV=production` and the provider is `fake`, Then the start-up fails naming `AI_PROVIDER`.
  - Defaults: `AI_BASE_URL` `https://api.groq.com/openai/v1` (any `http` or `https` URL), `AI_MODEL` `openai/gpt-oss-120b`.
  - `.env.example` lists `AI_PROVIDER`, `AI_BASE_URL`, `AI_API_KEY` (empty), `AI_MODEL`, `AI_HOURLY_LIMIT`, `AI_TIMEOUT_MS`, each with one comment line.
- **AC2** Given `openai-compatible`, When the loop calls the model, Then one `POST <AI_BASE_URL>/chat/completions` is sent with `Authorization: Bearer <key>`, `model`, `messages`, `tools`, `tool_choice`, `reasoning_effort: "low"`, `max_completion_tokens: 1024`, `temperature: 0` and the deadline's abort signal, and the reply's tool calls and text are read back.
  - 429 → a rate-limit failure; any other non-2xx or a network error → a provider failure; the abort → a time-out; a body without `choices[0].message` or with tool arguments that are not text → a bad response. Each becomes S07.3's 429 `ASSISTANT_BUSY`.
  - The key is in no error message, log line or response.
- **AC3** Given no AI setting in the shell and no network to the provider, When `pnpm verify` and `pnpm e2e` run, Then they pass: the integration tests and the test copy use the stand-in model, and every unit test of the real provider uses a stubbed `fetch` that it restores.
- **AC4** Given `.env` with `AI_API_KEY`, When `pnpm qa:serve:ai` runs, Then the test copy starts on :4100 with the real model, its `AI_` settings taken from `.env` and every other setting from `TEST_ENV`, runs both seeds and prints "QA server (real AI model): http://localhost:4100"; Given no `.env` or no key in it, Then it prints "pnpm qa:serve:ai needs AI_API_KEY in .env (see .env.example)." and exits 1 before building or touching the database.
  - Only `AI_BASE_URL`, `AI_API_KEY` and `AI_MODEL` are taken, and `AI_PROVIDER` is set to `openai-compatible`; the key is never printed.
  - By hand (C2): asking "Which gloves do I need for the Hot plate stirrer Rhine?" answers heat-resistant gloves, links "Hot plate stirrer Rhine" and shows the note; recorded in `qa.md`.
- **AC5** Given the test copy, When the assistant seed runs (in the Playwright `seed` project, `pnpm qa:serve`, `pnpm qa:serve:ai` and `pnpm eval:assistant`), Then it holds, through the API only: a pending new page, a rejected new page, a published page with a pending update, one with a rejected update, and a page published then deleted, each with words found nowhere else; none of their unapproved or deleted words is found by `GET /api/instruments` or answered at a page address.
  - Idempotent; refuses any address but the test copy, as the search seed does.
- **AC6** Given no `.env` or no key, When `pnpm eval:assistant` runs, Then it prints "pnpm eval:assistant needs AI_API_KEY in .env (see .env.example). No question was asked." and exits 1 before building or touching the database.
- **AC7** Given the 20 fixed questions and their replies, When the report is built, Then it prints for each: its number, the question, "answered" or "I don't know" or "busy", the answer, each link's name and slug, and PASS or FAIL; then "Answerable: <x>/15 (target at least 14)", "Unanswerable: <y>/5 (target 5)", "Links to pages that aren't approved: <z> (target 0)"; the exit code is 0 only when all three targets are met.
  - The questions: 15 that one seeded published page answers, each naming its instrument, covering protective equipment, a hazard, training, a Do NOT item, the emergency phone number and an emergency equipment location, across at least 8 pages, the first being C2's question; 5 that no published page answers, at least 3 of them about the assistant seed's pending, rejected or deleted content.
  - An answerable question passes when the expected slug is among its links (other published links allowed); an unanswerable one when the reply is "I don't know"; a link whose slug is not in `GET /api/instruments` before the run counts as "not approved". A "busy" reply is retried at most twice after 60 s (each retry printed) and fails if still busy; questions are 30 s apart.
- **AC8** Given the user's key, When the qa-engineer runs `pnpm eval:assistant` once, Then its full output and the three scores are recorded in `qa.md`, the run meets the M6 targets, and it is not repeated for a better score.

## Out of scope

- The production key and settings on the demo link (E08); other providers beyond the same OpenAI-compatible API.
- Changing the E06 seed's pages (design open question C).

## API contract

No change to the HTTP contract. Settings and commands:

- `AI_PROVIDER` `fake` (default) | `openai-compatible`; `AI_BASE_URL`; `AI_API_KEY`; `AI_MODEL`.
- `pnpm qa:serve:ai`, `pnpm eval:assistant` (root `package.json`).

| Method | Path | Who may call | Request → Response | Errors |
| ------ | ---- | ------------ | ------------------ | ------ |
| POST | /api/assistant/ask | Public (same answer for everyone) | as S07.3 | as S07.3 |
| POST | `<AI_BASE_URL>/chat/completions` (outgoing) | the server with `AI_API_KEY` | OpenAI Chat Completions with tools | 429 and others → `ASSISTANT_BUSY` |

## UI states

| Route | Loading | Empty | Error | Success |
| ----- | ------- | ----- | ----- | ------- |
| `/assistant` | as S07.1 | as S07.1 | as S07.3 | as S07.1, with real answers on `pnpm qa:serve:ai` |

## Approach

- **API:** `llm/openai-compatible.provider.ts` beside the fake, chosen by the S07.1 factory; settings in `config.ts` with the "all or nothing" style of `BOOTSTRAP_ADMIN_*` for the key.
- **Scripts:** the start, health, seed and stop steps of `e2e/qa-serve.ts` move to `e2e/helpers/test-server.ts`, shared with `e2e/eval-assistant.ts`; `qa-serve.ts` keeps its states and messages. `.env` is read only by `e2e/helpers/real-ai-env.ts` with Node's `util.parseEnv` (E07-D6). The assistant seed follows `e2e/helpers/search-seed.ts` and the update and reject steps of `e2e/helpers/review.ts`.

## Tickets

1. [BE-01 The OpenAI-compatible provider and its settings](be/BE-01-openai-compatible-provider.md)
2. [BE-02 The test copy with the real model, and the assistant seed](be/BE-02-real-model-test-copy.md)
3. [BE-03 pnpm eval:assistant](be/BE-03-eval-assistant.md)

## Known gaps

- B2 [major][be] (AC8 / M6, not met; kept by the user's decision on 2026-12-29: "I think we can ignore this eval"): the one counted `pnpm eval:assistant` scored answerable 15/15, unanswerable 2/5, 0 unapproved links. Questions 18–20 never reached the model because the free Groq key's limit of 100 requests a day ran out. It is not rerun in E07; M6 can still be measured at release (E08). See [qa.md](qa.md), round 2.
- F1 [minor][be]: `e2e/eval-assistant.ts:111-114` says "did not answer within 30 s" when the test copy exits during start-up ([review.md](review.md)).
- ~~F2 [minor][docs]: `apps/api/CLAUDE.md:35` doesn't give the AI key and production rules; the root `CLAUDE.md` and design doc §9 don't list `pnpm qa:serve:ai` or `pnpm eval:assistant`. The architect updates them at `/complete-epic`.~~ → fixed: closed by the architect's document updates at `/complete-epic` on 2027-01-01 (`apps/api/CLAUDE.md`, root `CLAUDE.md` Commands, design doc §9).
- Groq's free key allows about 25–33 assistant questions a day for all users; matters for the E08 demo.

## Verification

**GREEN** · 2026-12-27 · architect review round 1 APPROVE ([review.md](review.md)); two minor findings, F1 (`eval-assistant.ts` says "did not answer within 30 s" when the copy exited at once) and F2 (the AI settings and the two real-model commands are not yet in `apps/api/CLAUDE.md`, root `CLAUDE.md` and design doc §9, for `/complete-epic`). `pnpm verify` passed (shared 254, API unit 266, web 631, integration 665, docs-check OK) and `pnpm e2e` gave 177 passed, 1 skipped (both reported by the main session). No test read `.env` or reached the network. Every acceptance criterion a ticket covers has a passing test titled `S07.4 AC<n>`: `apps/api/test/unit/common/config.test.ts` (AC1), `apps/api/test/unit/modules/assistant/openai-compatible.provider.test.ts` (AC2, AC3), `apps/api/test/assistant-provider.int.test.ts` (AC1, AC2 through the real app), `e2e/tests/real-ai-env.spec.ts` (AC4), `e2e/tests/search-seed.setup.ts` (AC5) and `e2e/tests/assistant-eval-report.spec.ts` (AC6, AC7). Still to do at the browser-test step, with the user's key and approval: AC4's by-hand C2 question on `pnpm qa:serve:ai`, and AC8's one counted `pnpm eval:assistant` run, both recorded in `qa.md`.

## Changes

- 2026-12-29 · Main session `/build-epic E07`: QA round 1 FAIL (B1, fixed by backend-dev: Groq `tool_use_failed`/`output_parse_failed` now fall back to the forced `give_answer` call), round 2 FAIL only on B2; the user chose to skip another counted eval, so B2 is a known gap and the story is `done`.
