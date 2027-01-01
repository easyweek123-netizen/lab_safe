---
id: BE-01
story: S07.4
layer: be
status: done # todo | doing | done
depends_on: []
covers: [AC1, AC2, AC3]
updated: 2026-12-28
---

# BE-01 The OpenAI-compatible provider and its settings

**Goal:** with `AI_PROVIDER=openai-compatible` and a key, the assistant talks to `gpt-oss-120b` on Groq (or any OpenAI-compatible server); without them everything stays on the stand-in model. **Contract:** [story.md](../story.md#api-contract)

## Files

- create `apps/api/src/modules/assistant/llm/openai-compatible.provider.ts`
- change `apps/api/src/modules/assistant/assistant.module.ts` (the factory's second value)
- change `apps/api/src/common/config.ts` (`AI_PROVIDER` values, `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL`, the two refusals) and `apps/api/test/unit/common/config.test.ts`
- change `.env.example` (all `AI_` settings, key empty)
- create `apps/api/test/unit/modules/assistant/openai-compatible.provider.test.ts`

## Constraints

- E07-D4: Node's global `fetch`, no SDK, **no new dependency**. Parse the provider's reply with a local Zod schema of only the fields used; unknown fields ignored.
- The request as AC2; map every failure to S07.3's `LlmUnavailableError` with its kind; never put the key, the question or the provider's body in an error message or log.
- Configuration only through `APP_CONFIG`; a missing key with `openai-compatible`, or `fake` in production, fails the start-up with the existing one-line `ConfigError`, naming the setting and never its value.
- Unit tests stub `fetch` with `vi.stubGlobal` and restore it; no test may reach the network (AC3). Titled `S07.4 AC<n>`.
- Schema change: no.

## Out of scope

The scripts that use a real key (BE-02, BE-03); production settings (E08).

## Implementation notes

**Files changed:**

- apps/api/src/modules/assistant/llm/openai-compatible.provider.ts
- apps/api/src/modules/assistant/assistant.module.ts
- apps/api/src/common/config.ts
- apps/api/test/unit/common/config.test.ts
- apps/api/test/unit/modules/assistant/openai-compatible.provider.test.ts
- apps/api/test/assistant-provider.int.test.ts
- .env.example
- apps/api/src/modules/assistant/llm/llm-provider.ts (B1)
- apps/api/src/modules/assistant/assistant.service.ts (B1)
- apps/api/src/modules/assistant/assistant-prompt.ts (B1)
- apps/api/test/unit/modules/assistant/assistant.service.test.ts (B1)
- apps/api/test/unit/modules/assistant/assistant-prompt.test.ts (B1)

**Differences from the ticket:**

- Added `apps/api/test/assistant-provider.int.test.ts`, which is not in the ticket's file list. It starts the real app with `AI_PROVIDER=openai-compatible` and a made-up key, checks that the factory picks `OpenAiCompatibleProvider`, and checks that a 429, a 500 and an unreadable body from a stubbed `fetch` each become 429 `ASSISTANT_BUSY` with no key in the response. Its `fetch` is stubbed and then restored, so nothing reaches the network.
- Existing tests in `config.test.ts` changed to match the new rules. No check was loosened:
  - The two defaults tests (`TC-7.3`) now also expect `AI_BASE_URL` and `AI_MODEL`.
  - The `S07.1 AC2` refusal message is now "must be fake or openai-compatible".
  - The `S02.1 AC14` production cases now set `AI_PROVIDER=openai-compatible` with a key, because production now refuses `fake`.
- `AI_API_KEY`: an empty value, or one of only spaces, counts as unset, so the empty line in `.env.example` means "no key". `AI_MODEL` must not be empty. `AI_BASE_URL` accepts only `http` and `https`, and a trailing `/` is dropped before `/chat/completions` is appended.
- Production with `AI_PROVIDER` unset is refused too, because the default is `fake`. The message is `AI_PROVIDER: must be openai-compatible when NODE_ENV is production`.
- The provider logs one warning for a non-2xx reply (changed by B1, below). An error's `cause` holds only the caught error's name (for example `TypeError`), never its message, so no provider text, URL or key can travel with it.
- The provider is created by the factory with explicit settings and has no `@Injectable()`. The factory narrows `AI_API_KEY` with a `ConfigError` that cannot be reached, because `loadConfig` already refuses a missing key.

**B1 (qa run 1: every real question ended as 429 `ASSISTANT_BUSY` after `The model answered HTTP 400.`):**

- **Cause.** The request itself was valid: rounds 1 and 2 (search, read) succeeded on Groq. In round 3, after reading the page, `gpt-oss-120b` wrote its answer as plain text instead of calling `give_answer` (for example "Heat-resistant gloves are required. Sources: hot-plate-stirrer-rhine Status: answered"). Under `tool_choice: "required"`, Groq does not return such a reply. It answers `400 invalid_request_error` with code `tool_use_failed` ("Tool choice is required, but model did not call a tool"), or `output_parse_failed` when the text can't be parsed. The provider mapped every non-2xx to `error`, so the service answered `ASSISTANT_BUSY`. Prompt rule 3, "Write plain text: …", also invited a text reply.
- **Fix 1, logging.** A non-2xx reply now logs one line: `The model answered HTTP <status>. Provider error: type=…, code=…, message=…`. Only those three fields of the body's `error` object are logged, never `failed_generation`. The text is one line, cut to `PROVIDER_ERROR_LOG_MAX` (300) characters, with the key masked as `[key]` if the provider repeats it. A body that is not JSON, or has no `error` object, logs only the status. The request body and the question are never logged.
- **Fix 2, new failure kind `no-tool-call`.** A 400 with code `tool_use_failed` or `output_parse_failed` is now `LlmUnavailableError('no-tool-call')`. Every other non-2xx is still `error`, and 429 is still `rate-limit`.
- **Fix 3, the loop.** When round 1, 2 or 3 fails with `no-tool-call`, the service goes straight to the forced call: only `give_answer`, `tool_choice` naming it, and the same messages. This is E07-D2's 4th call, brought forward; it adds no call (at most 4, as before). If the forced call is refused too, the reply is still 429 `ASSISTANT_BUSY`. A model that returns plain text in a 2xx reply still gets `unknown` at once, as before (`S07.1 AC5`, unchanged).
- **Fix 4, the prompt.** Rule 3 now says the plain text goes in `give_answer`'s "answer". Rule 6 says "Every reply is a tool call; never reply with text alone. Finish by calling give_answer, also when the status is "unknown"."
- **Request shape checked against Groq's docs:** `tool_choice` (`"required"` / `{type:"function", function:{name}}`), `max_completion_tokens`, `reasoning_effort`, `temperature`, the `tool` role with `tool_call_id`, and `content: null` beside `tool_calls` were all accepted (rounds 1 and 2 got 200). No request field changed.
- **Real model (Groq, `pnpm qa:serve:ai`, 10 questions in all, within the approved limit).** Before the fix (2 questions): HTTP 400 `tool_use_failed` in round 3. With only the prompt fix (5 questions): gloves answered; the emergency phone question got 400 `output_parse_failed` in round 3 ("We have answer: emergency phone number 112."); 3 were Groq's 429 (10 requests a minute on this key, and one question takes 3 or 4 calls). With all fixes (3 questions, 25 s apart): gloves → "Heat-resistant gloves" with the source `hot-plate-stirrer-rhine`; emergency phone → "112" with the same source; "What is the boiling point of mercury?" → `unknown`. No 400 came up in that last run, so the `no-tool-call` path was not seen live; unit tests cover it.
- **Diagnosis only.** For the diagnosis, a temporary log line printed Groq's error body, including `failed_generation`, to the local test copy's console. It is removed, and the console logs were deleted. No log held `Bearer` or `gsk_`.
- **Environment.** About 9,400 files under `node_modules` were iCloud "dataless" placeholders that never downloaded, so vitest hung on reading them. `pnpm install --offline --frozen-lockfile --force` relinked them from the pnpm store, with no lockfile or version change. Some `.git` objects and `apps/web/node_modules/.vite` are dataless too; they were left as they are.
- **Known limit.** Groq's 10 requests a minute on this key: back-to-back questions get 429 → busy. That is the existing risk "Provider limits" in the design, not B1.
