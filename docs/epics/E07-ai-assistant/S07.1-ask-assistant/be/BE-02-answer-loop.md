---
id: BE-02
story: S07.1
layer: be
status: done # todo | doing | done
depends_on: [BE-01]
covers: [AC2, AC3, AC5, AC6]
updated: 2026-12-23
---

# BE-02 The answer loop with the stand-in model

**Goal:** `AssistantService.ask(question)` runs the tool loop against an `LlmProvider` and returns an `AssistantReply` whose sources were really read; the deterministic `FakeLlmProvider` drives it. **Contract:** [story.md](../story.md#api-contract)

## Files

- create `apps/api/src/modules/assistant/llm/llm-provider.ts` (the interface, its message, tool-call and request types, the `LLM_PROVIDER` token)
- create `apps/api/src/modules/assistant/llm/fake-llm.provider.ts`
- create `apps/api/src/modules/assistant/assistant-prompt.ts` (system prompt and the three tool definitions)
- create `apps/api/src/modules/assistant/source-check.ts` (pure)
- create `apps/api/src/modules/assistant/assistant.service.ts`
- change `apps/api/src/modules/assistant/assistant.module.ts` (provides the service and `LLM_PROVIDER` → the fake)
- create `apps/api/test/unit/modules/assistant/source-check.test.ts`, `assistant.service.test.ts` (a scripted provider and stubbed tools), `fake-llm.provider.test.ts`

## Constraints

- The loop as in design "Data models" and the sequence diagram: rounds 1–3 offer all three tools with `tool_choice: required`; a 4th call offers only `give_answer`, forced (E07-D2); at most 3 tool calls run per round, each extra call gets a "skipped" tool result; every tool call id gets exactly one tool message.
- The "read" set and the conversation live inside one `ask` call, never on the service instance (it is shared by concurrent requests).
- `give_answer` arguments parsed with an API-only Zod schema; invalid arguments, plain text instead of the tool, an empty answer or no source left → `{ status: "unknown" }`. `checkSources` keeps read slugs in the model's order, each once, with the name as read.
- The answer goes out unchanged except trimmed and cut at `ANSWER_MAX` (AC6); nothing in its text becomes a source.
- System prompt (English): answer only from pages read with `get_safety_page`; plain text, no Markdown, no links; "unknown" when the pages read don't answer; cite the slugs read; always finish with `give_answer`.
- The fake follows design "The stand-in model": stateless, decides from the messages it is given; strips `[[fake:…]]` triggers before searching; triggers here: `cite=<slug>`, `markup`, `no-answer`, `loop`. No network, no timer.
- The provider call takes an `AbortSignal` parameter now (S07.3 sets the deadline); a thrown provider error propagates for now (S07.3 maps it).
- Never log the question or the answer.
- Unit tests titled `S07.1 AC<n>`.
- Schema change: no.

## Out of scope

The endpoint (BE-03); the limit, deadline and failure triggers (S07.3); the real provider (S07.4).

## Implementation notes

**Files changed:**

- apps/api/src/modules/assistant/llm/llm-provider.ts
- apps/api/src/modules/assistant/llm/fake-llm.provider.ts
- apps/api/src/modules/assistant/assistant-prompt.ts
- apps/api/src/modules/assistant/source-check.ts
- apps/api/src/modules/assistant/assistant.service.ts
- apps/api/src/modules/assistant/assistant.module.ts
- apps/api/test/unit/modules/assistant/assistant-stubs.ts
- apps/api/test/unit/modules/assistant/source-check.test.ts
- apps/api/test/unit/modules/assistant/assistant.service.test.ts
- apps/api/test/unit/modules/assistant/fake-llm.provider.test.ts

**Differences from the ticket:**

- `LlmProvider.complete(request, signal)` with `LlmRequest { messages, tools, toolChoice: 'required' | { name } }` and `LlmResponse { content, toolCalls: { id, name, arguments }[] }`; `arguments` is the model's JSON text, decoded by the service (undecodable → the tools get `undefined` and answer "Invalid arguments"). Messages follow OpenAI's roles (`system`, `user`, `assistant` with `toolCalls`, `tool` with `toolCallId`), so S07.4 maps them one to one.
- `AssistantService.ask(question)` creates its own `AbortController` signal for now; S07.3 replaces it with `AbortSignal.timeout(AI_TIMEOUT_MS)`.
- A `give_answer` call ends the question at once, even when it comes in a round with other calls; those other calls are not run (the model has not seen their results, so a page "read" in the same round is not a source). A forced 4th call answered with another tool, or plain text in any round, gives `unknown` with no further call.
- An unknown tool name gets a short "Unknown tool" result and counts towards the 3 calls of its round. The (at most 3) tool calls of a round run one after the other.
- `assistant-stubs.ts` is a shared helper for the three unit tests (stubbed `AssistantTools`, a scripted and a recording provider); it is not a test file.
- The fake: `cite=<slug>` reads as usual and then cites only `<slug>` (so the API reply is `unknown` unless that slug was read); `markup` puts HTML (`<script>`, a `javascript:` link), a Markdown link and an image before the quoted lines; `no-answer` writes plain text on the first call; `loop` asks for 4 searches each round (one skipped every time) and, on the forced call, answers `unknown` because it read nothing. "Shares a word" ignores a short list of English stop words in the fake and skips the page's `Safety page:` header line. The fake has no `signal` parameter yet (S07.3 adds it for `slow`).
- Nothing is logged by the loop, so neither the question nor the answer can reach a log.
