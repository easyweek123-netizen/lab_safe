---
status: approved # draft | approved (set by /build-epic)
updated: 2027-01-01
---

# E07 technical design

| **Author** | architect |
| --- | --- |
| **Status** | see `status:` above |
| **Date** | 2026-12-23 |
| **Reviewer** | the user (approves by running `/build-epic`) |

## Objective

Add the AI safety assistant (US5): anyone asks one question on `/assistant` and gets an answer taken only from the live versions of published pages, with a link to each page the assistant really read, or "I don't know". One site-wide hourly count caps the cost (R2). The epic also proves the assistant part of R1, M3 and US13, and measures M6 with the real model, while `pnpm verify` and `pnpm e2e` never need a key or the network (C16).

## Background

`PublishedInstrumentsQuery` is the only public read of page content (I1, E06-D1): it joins a revision only through `published_revision_id`, takes no caller, and a deleted page has no rows (D16). The design doc already fixes the assistant's shape: `gpt-oss-120b` on Groq through an OpenAI-compatible API behind `LlmProvider` (D11), a single-question librarian with `search_safety_pages` and `get_safety_page`, at most 3 tool rounds and server-checked sources (D12), the `assistant_usage` table with an atomic upsert (I10), and `FakeLlmProvider` in every test (§7). Nothing of it exists yet: no `assistant` module, no `AI_*` setting, no table, no screen. E06 left the optional `search_vector` column to E07. The e2e stack seeds 50 published pages through the API (E06-D4); every seeded page shares the same guideline text, and only identity, room, level, hazards, PPE and pictograms differ.

## Requirements

US5 and R2, plus the assistant parts of R1, M3, US13 and M6, and NFR2, NFR3, NFR5, NFR6 for the new screen. Criteria C1–C16, the rules and the product open questions 1–12 with the options chosen: [epic.md](epic.md).

## Design

```mermaid
flowchart LR
  subgraph Browser
    H["AppShell header<br/>'Ask the assistant'"] --> AP["/assistant AssistantPage"]
  end
  AP -->|"POST /api/assistant/ask {question}"| AC[AssistantController @Public]
  AC --> AS[AssistantService]
  AS -->|"1 reserve (I10)"| US[AssistantUsageService] --> DB[(assistant_usage)]
  AS -->|"2 up to 4 calls"| LP{{LlmProvider}}
  LP -.AI_PROVIDER=fake.-> FK[FakeLlmProvider]
  LP -.openai-compatible.-> OA[OpenAiCompatibleProvider<br/>fetch → Groq]
  AS -->|"3 tool calls"| AT[AssistantTools]
  AT -->|"searchText / findBySlug"| Q[PublishedInstrumentsQuery] --> PG[(published revisions only)]
```

```mermaid
sequenceDiagram
  participant B as Browser
  participant S as AssistantService
  participant U as AssistantUsageService
  participant M as LlmProvider
  participant T as AssistantTools
  B->>S: POST /api/assistant/ask {question} (Zod: trimmed, 1–500, else 400)
  S->>U: reserve(hourBucket(now), AI_HOURLY_LIMIT)
  U-->>S: no row → 429 ASSISTANT_BUSY (not counted, model not called)
  loop rounds 1–3, tool_choice required, deadline AI_TIMEOUT_MS
    S->>M: system prompt + question + earlier tool results, 3 tools
    M-->>S: tool calls (at most 3 run per round) · or 400 "no tool call" → go to call 4 now
    S->>T: search_safety_pages(query) → ≤ 5 {slug, name}
    S->>T: get_safety_page(slug) → live text; slug added to "read"
  end
  S->>M: call 4 (if no answer yet): only give_answer, forced
  M-->>S: give_answer {status, answer, sources}
  S->>S: sources ∩ read (order kept, no repeats); none left → unknown
  S-->>B: 200 AssistantReply · any provider failure or time-out → 429 ASSISTANT_BUSY
```

## Technical implementation

### Data models

One new table, from migration `CreateAssistantUsage` (S07.3 BE-01; generating and running it need the user's approval). No `search_vector` column (E07-D3), no other change.

```mermaid
erDiagram
  assistant_usage {
    timestamptz hour_bucket PK "UTC hour start"
    int message_count "CHECK >= 1"
    timestamptz created_at
    timestamptz updated_at
  }
```

| Rule (epic.md "Rules") | Enforced by |
| --- | --- |
| Only published pages, as their live version, the same for everyone (R1) | `AssistantTools` reads only through `PublishedInstrumentsQuery`: the new `searchText(query)` and the existing `findBySlug(slug)`, both joining through `published_revision_id` with `APPROVED` and taking no caller (E07-D1). The route is `@Public()` and never reads `@CurrentUser()` |
| The model sees no contributor, email of an author, note, version or photo | `safety-page-text.ts` turns a `PublishedSafetyPage` into compact text from `page.content` and `labRoom` only, with the shared list labels; `lastApproved` and `photoId` are left out |
| Links only to pages read for this question; otherwise "I don't know" | `AssistantService` keeps a per-request "read" set of slugs that `get_safety_page` returned a page for; `checkSources` (pure, `source-check.ts`) keeps the answer's sources in that set, each once, with the name as read; `answered` with none left, an empty answer, or no valid `give_answer` → `unknown` |
| Plain text, English | The answer is returned as the model wrote it (cut at `ANSWER_MAX`); the web renders it as a text node with line breaks kept, never as HTML or Markdown; the system prompt asks for plain English |
| At most 3 tool rounds | Rounds 1–3 offer all three tools with `tool_choice: required`; a 4th call offers only `give_answer`, forced (E07-D2). At most 3 tool calls run per round; extra calls get a "skipped" tool result. As built (S07.4 B1): when the provider refuses round 1, 2 or 3 because the model gave no tool call (`LlmUnavailableError('no-tool-call')`, Groq's 400 `tool_use_failed` or `output_parse_failed`), the forced call comes at once with the same messages, so still at most 4 calls; a refused forced call is 429. Plain text in a 2xx reply is still `unknown` at once |
| 500 characters, not empty | Shared `AskAssistantRequest`: trimmed, 1 to `QUESTION_MAX` (500) → 400 `VALIDATION_FAILED` before anything counts |
| One hourly count; refused, empty and over-long questions don't count (R2, I10) | `AssistantUsageService.reserve` runs one statement after validation and before the model: `INSERT … (hour_bucket, 1) ON CONFLICT (hour_bucket) DO UPDATE SET message_count = message_count + 1 WHERE message_count < $limit RETURNING`; no row → 429. The row lock serialises two last questions (C10). `hourBucket(now)` (pure) is the UTC hour start, which is the local clock hour in Linz |
| Limit configurable, default 100 | `AI_HOURLY_LIMIT` in `config.ts`, whole number ≥ 1, default 100 |
| Failures and time-outs look like the limit | Every provider error, provider 429, unreadable provider body, provider refusal for no tool call and the `AI_TIMEOUT_MS` deadline (default 15 000, one `AbortSignal` for the whole question) → 429 `ASSISTANT_BUSY` "The assistant is busy. Try again later."; the question stays counted |
| Nothing stored but the count (NFR5) | No table or log gets the question or the answer; the question travels only in the POST body (never the URL); a provider's non-2xx reply logs its status and its error's `type`, `code` and `message` on one line, at most 300 characters, with the key masked (as built, S07.4 B1); never the request, `failed_generation`, the question or the key |

`assistant_usage` has the hour as its natural key and no `id` (an exception to the UUID rule, as the design doc already draws it). Old hours stay; at 24 rows a day they need no clean-up.

### API layer

Shared, in `packages/shared/src/schemas/assistant.ts` (exact fields in S07.1 "API contract"): `QUESTION_MAX` (500), `ANSWER_MAX` (4000), `AskAssistantRequest`, `AssistantSource`, `AssistantReply` (`answered` with `answer` and ≥ 1 `sources`, or `unknown`); `ASSISTANT_BUSY` joins `ErrorCode` (S07.3).

| Method | Path | Who may call | Request → Response | Errors |
| ------ | ---- | ------------ | ------------------ | ------ |
| POST | /api/assistant/ask | Public (anyone, same answer; the origin check applies) | `AskAssistantRequest { question }` → 200 `AssistantReply` | 400 `VALIDATION_FAILED` (`fields: question`) · 403 `FORBIDDEN` (origin check) · 429 `ASSISTANT_BUSY` (limit, provider failure, provider rate limit, time-out) |

Module `assistant/` (imports `InstrumentsModule`; `forFeature([AssistantUsage])`): controller, `AssistantService` (the loop), `AssistantTools`, `AssistantUsageService`, `assistant-prompt.ts` (system prompt and the three tool definitions), `safety-page-text.ts`, `source-check.ts`, `hour-bucket.ts`, and `llm/` with the `LlmProvider` interface and token, `FakeLlmProvider` and `OpenAiCompatibleProvider` (chosen by `AI_PROVIDER` in a factory provider). `searchText` matches any word of the query (a bound `plainto_tsquery('english', …)` turned into OR) against `to_tsvector('english', …)` of the published revision, weighted name, manufacturer and model first, then hazards and PPE (codes as words) with their notes, then the other text; ranked with `ts_rank`, then name; at most 5; a query of only stop words returns nothing. As built: the emergency phone is in the third weight; the emergency equipment, the responsible person and the training are not searched, but they are in the page text the model reads.

**The stand-in model** (`FakeLlmProvider`, `AI_PROVIDER=fake`, the default; refused when `NODE_ENV=production`): it drives the real loop from the conversation alone. Round 1 searches the question; then it reads the first result; then it answers with the read text's lines that share a word with the question, citing that slug; no result → `unknown`. Trigger phrases in the question force the edge cases: `[[fake:cite=<slug>]]` (cites a page it did not read), `[[fake:markup]]` (HTML and a Markdown link in the answer), `[[fake:no-answer]]` (plain text instead of `give_answer`), `[[fake:loop]]` (keeps searching), and from S07.3 `[[fake:provider-error]]`, `[[fake:rate-limit]]`, `[[fake:slow]]`.

**The real model** (S07.4): `OpenAiCompatibleProvider` posts to `${AI_BASE_URL}/chat/completions` with Node's own `fetch` (E07-D4): `model`, `messages`, `tools`, `tool_choice`, `reasoning_effort: low`, `max_completion_tokens` 1024, `temperature` 0, the key as a Bearer token. Settings: `AI_PROVIDER` (`fake` | `openai-compatible`), `AI_BASE_URL` (default `https://api.groq.com/openai/v1`), `AI_API_KEY` (required for `openai-compatible`), `AI_MODEL` (default `openai/gpt-oss-120b`), `AI_HOURLY_LIMIT`, `AI_TIMEOUT_MS`. As built: an empty or blank key counts as unset; `AI_BASE_URL` takes only `http` or `https`; production refuses `fake` and an unset `AI_PROVIDER`. The system prompt says every reply is a tool call and the answer goes in `give_answer` (B1).

### UI layer

| Route | Who sees it | Loading | Empty | Error | Success |
| ----- | ----------- | ------- | ----- | ----- | ------- |
| `/assistant` (`src/pages/assistant/`) | everyone, no login | `status` "Searching the safety pages…"; "Ask" `aria-disabled`, a second submit sends nothing | before asking: h1 "Ask the safety assistant", labelled box "Your question", "Ask", the privacy line; empty or only spaces: "Type a question." next to the box, nothing sent | `alert` "The assistant is busy. Try again later." for every failure (429, 5xx, offline, a body outside the contract, no reply within 20 s); the box keeps the question | "You asked: <question>", h2 "Answer", the text, "Sources" with one link per page (its name → `/instruments/<slug>`), the note · or "I don't know. None of the approved safety pages answers this question." and the note, no link |
| every route | everyone | – | – | – | `AppShell` header link "Ask the assistant" → `/assistant` |

- `useAskAssistant` in `src/api/assistant.ts`: a `useMutation` (`networkMode: 'always'`, no retry), so the reply lives only in memory and a new question replaces it; nothing goes to the address, storage or a cookie. `apiSend` gains an optional abort signal for the 20 s backstop.
- One `aria-live="polite"` region, present from the start, holds the loading text and the reply, so it is announced without moving focus (C13); the busy text is the page's `alert`. The box has `maxLength` `QUESTION_MAX` and the privacy line as its description.
- The texts live in `assistant-messages.ts`, word for word from epic open question 3.

### Testing

- **Unit:** the shared schemas; `hourBucket`; `checkSources`; `safety-page-text`; the loop with a scripted provider (rounds, the forced answer, skipped calls, unknown fallbacks, the deadline); `OpenAiCompatibleProvider` with a stubbed `fetch` (request shape, 429, 5xx, network error, abort, bad body; the key never in a message); config (`AI_*` defaults and refusals).
- **Integration** (`assistant-tools.int.test.ts`, `assistant.int.test.ts`, `assistant-leaks.int.test.ts`, `assistant-limit.int.test.ts`): the tools' ranking and refusals, the endpoint with the fake, every C4 case, identical bodies for every role, the origin check, no cookie, a scan of every table for the question's unique token; the M3 cases for the tools and for what the model is given (a spy on `LlmProvider.complete` records every message); the limit, the clock hour, the default, what counts, two at once, the failures. `vitest.int.config.mts` and `TEST_ENV` set `AI_PROVIDER=fake`.
- **Web** (MSW): every state of the UI table, plain text, focus and announcements, one question at a time.
- **e2e, both widths:** the C1 journey on the seeded "Hot plate stirrer Rhine", "I don't know", keyboard only, no cookie, the pending update and the deleted page, provider failure then search; `every-screen-375` adds `/assistant` with an answer.
- **By hand:** Lighthouse on `/assistant` with an answer (C13); C2 on `pnpm qa:serve:ai`; `pnpm eval:assistant` once (C15, M6); the limit with `AI_HOURLY_LIMIT=2 pnpm qa:serve` from two browsers (C9). All recorded in the stories' `qa.md`.

## Additional considerations

### Privacy

The question leaves our server for the AI provider; the privacy line says so (open question 8). We keep only the hour's count: no question, answer, IP or cookie. The question is never in a URL, so it is not in browser history or access logs. Tool results carry only public page content.

### Security

- **No leak by construction:** the tools read only published live versions; the model can't name a page into a link, since links come only from the checked sources; a prompt-injected question or page text can reach nothing unpublished.
- **No markup:** the answer is a React text node, so HTML, Markdown or a `javascript:` link from the model are shown as typed.
- **Inputs:** the question is validated by Zod; tool arguments are parsed with Zod (query ≤ 200, slug as `InstrumentSlugParam`), bound in SQL, never concatenated.
- **Secrets:** the key exists only in the server's environment, never in a response, log or error; `AI_BASE_URL` comes only from configuration.
- **Abuse:** the site-wide limit, the 500-character cap and the deadline bound cost and time. POST passes `RequestOriginGuard`.

#### Who may do what

| Endpoint or screen | anonymous | pending, rejected | contributor (also an author) | admin |
| ------------------ | --------- | ----------------- | ---------------------------- | ----- |
| `POST /api/assistant/ask` (same body for all) | ✓ | ✓ | ✓ | ✓ |
| `/assistant` and the header link | ✓ | ✓ | ✓ | ✓ |
| A POST from another origin or not JSON | ✗ 403 | ✗ 403 | ✗ 403 | ✗ 403 |

### Performance

At most 4 model calls per question and one 15 s deadline; the tool queries scan about 100 published revisions (milliseconds). About 3–5 K tokens a question; Groq's free tier allows about 8 K tokens and 30 requests a minute, so a burst can hit the provider's limit first, which is shown as "try again later".

### Deployment

Migration `CreateAssistantUsage` (user approval). New settings in `config.ts` and `.env.example` (key empty). New root scripts: `pnpm qa:serve:ai` and `pnpm eval:assistant`, which reset `labsafe_test` through the same guard and read only the `AI_` settings from `.env` with Node's `util.parseEnv` (E07-D6). No new dependency. The production key and settings are E08's.

## Decisions

| # | Decision | Why | Options considered |
| --- | -------- | --- | ------------------ |
| E07-D1 | The tools read only through `PublishedInstrumentsQuery` (new `searchText`, existing `findBySlug`), with no caller | R1, US13 and "the same for everyone" hold by construction, as for search (E06-D1); one class to review | A separate assistant query on revisions (one wrong join leaks an update) |
| E07-D2 | The final reply is a third tool, `give_answer {status, answer, sources}`, forced on the 4th call, instead of JSON in the message text (refines D12) | Groq's gpt-oss does not combine structured outputs with tools, and tool arguments are the model's reliable structured channel; forcing it bounds the rounds | JSON in `content` (often wrapped in prose); `response_format` (not with tools on Groq) |
| E07-D3 | Full-text search is computed per query over the published revision; no `search_vector` column or index | About 100 rows scan in milliseconds (as E06-D2); nothing to keep in sync; no migration beyond the count table | A generated `search_vector` with a GIN index; `ILIKE` (no ranking, no word match) |
| E07-D4 | The OpenAI-compatible client is about 100 lines on Node's `fetch`, no SDK | No new dependency; only `chat/completions` is needed; the same code serves Groq, OpenRouter and Ollama | `openai` npm package |
| E07-D5 | The count is reserved in one atomic statement before the model is called | A refused question never reaches the model; two last questions can't both pass (C10); a failure stays counted (open question 6) | Count after the reply (two can pass); a transaction around the model call (holds a lock for seconds) |
| E07-D6 | Only `pnpm qa:serve:ai` and `pnpm eval:assistant` use the real model; each starts its own test copy and takes only the `AI_` settings from `.env` itself | Agents never read `.env`; the test copy keeps the test database and test admin; `pnpm verify` and `pnpm e2e` stay fake (C16) | `--env-file` (loads `DATABASE_URL` too); a key in the shell; the dev server |

## Risks

- **Provider limits** (Groq free tier: about 8 K tokens a minute, 1 K requests a day): a busy minute or a long eval run gets 429. Mitigation: "try again later"; the eval pauses between questions (open question B); lower `AI_HOURLY_LIMIT` for the demo. **As it happened:** the user's key allows 10 requests a minute and 100 a day (about 25–33 questions a day), and the one counted eval ran out on questions 18–20 (S07.4 B2, kept by the user). E08 needs a higher limit or a lower `AI_HOURLY_LIMIT`.
- **The model answers badly or cites the wrong page** (the PRD's top risk). Mitigation: checked sources, "I don't know" by default, the note, M6 with one counted run.
- **The fake proves the plumbing, not the quality.** M6 with the real model is the only quality check; without the user's key the epic can't be accepted (epic open question 10).
- **Prompt injection** in a question or a page: it can only change wording, not reach unpublished data or create a link.
- **An hour boundary inside a test** could reset the count. Mitigation: limit tests set the hour's row themselves from `hourBucket`.

## Stories

1. [S07.1 Ask the assistant](S07.1-ask-assistant/story.md) · C1, C3, C4, C12, C13, C14, C16 (journeys, 375 px) · depends on: none
2. [S07.2 Answers only from approved pages](S07.2-approved-only/story.md) · C5, C6, C7, C8 · depends on: S07.1
3. [S07.3 Try again later](S07.3-try-again-later/story.md) · C9, C10, C11, C14 (count only) · depends on: S07.1
4. [S07.4 The real model, measured](S07.4-real-model-m6/story.md) · C2, C15, C16 (no key, no network) · depends on: S07.3 (the real model only behind the limit)

## References

- Design doc §3 (I1, I10), §6.3, §7, §10, D11, D12, D16; [E06 design](../E06-search-filters/design.md) E06-D1, E06-D2, E06-D4.
- Groq: [rate limits](https://console.groq.com/docs/rate-limits), [API reference](https://console.groq.com/docs/api-reference) (`tool_choice`, `reasoning_effort`), [structured outputs](https://console.groq.com/docs/structured-outputs) (not with tool use), [local tool calling](https://console.groq.com/docs/tool-use/local-tool-calling), [gpt-oss-120b](https://console.groq.com/docs/model/openai/gpt-oss-120b).
- [Pydantic AI "tool output"](https://ai.pydantic.dev/output/) (a final-answer tool); [kapa.ai on grounded answers](https://www.kapa.ai/library/how-to-reduce-hallucinations-in-a-documentation-chatbot).
- PostgreSQL: [text search controls and ranking](https://www.postgresql.org/docs/15/textsearch-controls.html), [`INSERT … ON CONFLICT`](https://www.postgresql.org/docs/15/sql-insert.html#SQL-ON-CONFLICT).
- Node: [`util.parseEnv`](https://nodejs.org/api/util.html#utilparseenvcontent).

## Open questions

Each has the simple option chosen until the user answers.

A. **Where is C2 checked?** *Chosen:* on `pnpm qa:serve:ai`, which is `pnpm qa:serve` with the `AI_` settings from `.env`; plain `pnpm qa:serve` stays fake. Like `qa:serve`, it and `pnpm eval:assistant` reset `labsafe_test`; root `CLAUDE.md` lists only `verify`, `e2e` and `qa:serve` as allowed without asking.
B. **Pacing the M6 run.** *Chosen:* `pnpm eval:assistant` waits 30 s between questions and retries a "busy" reply at most twice after 60 s, printing each retry. A busy reply has no answer to score, so this is not a re-run (epic open question 10). A run takes about 10–15 minutes.
C. **M6 questions name their instrument.** *Chosen:* yes ("Which gloves do I need for the Hot plate stirrer Rhine?"), because the 50 seeded pages share their guideline text; the E06 seed stays unchanged. The unapproved and deleted content comes from a new assistant seed with unique words, also run by `qa:serve`.
D. **Time limits.** *Chosen:* the server's deadline is `AI_TIMEOUT_MS` (15 000) for the whole question; the browser gives up after 20 s, in case the network itself hangs.
E. **The stand-in model in production.** *Chosen:* refused at start-up when `NODE_ENV=production`, so the demo can never give made-up answers.
F. **The answer's length.** *Chosen:* cut at `ANSWER_MAX` (4000 characters) on the server; `max_completion_tokens` 1024 keeps it well below.

## Changes

- 2027-01-01 · Architect `/complete-epic E07`, as built (from the tickets' implementation notes; no decision and no acceptance criterion changed). Loop: a provider refusal for no tool call (`no-tool-call`, S07.4 B1) brings E07-D2's forced `give_answer` call forward, still at most 4 calls; the prompt says every reply is a tool call. Provider errors log type, code and message (300 characters, key masked), never the key, request or question. `searchText` doesn't search emergency equipment, the responsible person or training (they are in the read text). Settings: blank key is unset, `http`/`https` only, production refuses an unset `AI_PROVIDER` too. Risks: the Groq limits seen (10 a minute, 100 a day) and the M6 run they cut short (B2). Earlier departures from the design doc, E07-D2 and E07-D3, are now in the design doc (D9, D12, §3, §7). As-built details recorded only in the tickets: the eval fails an answerable question that also links a page outside the published slugs (S07.4 BE-03), the S07.2 leak tests check the system prompt and tool results and blank out the first-name slug (S07.2 BE-01).
