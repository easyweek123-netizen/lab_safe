---
id: BE-02
story: S07.3
layer: be
status: done # todo | doing | done
depends_on: [BE-01]
covers: [AC4, AC6]
updated: 2026-12-26
---

# BE-02 Provider failures and the deadline

**Goal:** a failing, rate-limited or slow model gives the same 429 `ASSISTANT_BUSY` as the limit, within `AI_TIMEOUT_MS`, and the question stays counted. **Contract:** [story.md](../story.md#api-contract)

## Files

- change `apps/api/src/modules/assistant/llm/llm-provider.ts` (one `LlmUnavailableError` for every provider failure, with its kind: error, rate limit, time-out, bad response)
- change `apps/api/src/modules/assistant/llm/fake-llm.provider.ts` (triggers `provider-error`, `rate-limit`, `slow`; `slow` waits until its abort signal fires)
- change `apps/api/src/modules/assistant/assistant.service.ts` (one `AbortSignal.timeout(AI_TIMEOUT_MS)` for the whole question; any `LlmUnavailableError` or abort → 429)
- change `apps/api/src/common/config.ts` (`AI_TIMEOUT_MS`) and `apps/api/test/unit/common/config.test.ts`
- change `.env.example` (`AI_TIMEOUT_MS` with its default)
- change `apps/api/test/unit/modules/assistant/assistant.service.test.ts` and `apps/api/test/assistant-limit.int.test.ts`

## Constraints

- The 429 body is the shared error format with `ASSISTANT_BUSY` and the fixed message; no provider text, status or stack reaches the client.
- An error that is not a provider failure (for example the database) stays a 500 `INTERNAL_ERROR` through the existing filter.
- One `Logger` warning per failure with its kind; never the question, the answer or a key.
- Integration tests use `AI_TIMEOUT_MS=200` for `slow`, so the suite stays fast; the count is checked after each failure (AC4).
- Tests titled `S07.3 AC<n>`.
- Schema change: no.

## Out of scope

The real provider's HTTP errors (S07.4 BE-01 maps them to `LlmUnavailableError`).

## Implementation notes

**Files changed:**

- apps/api/src/modules/assistant/llm/llm-provider.ts
- apps/api/src/modules/assistant/llm/fake-llm.provider.ts
- apps/api/src/modules/assistant/assistant.service.ts
- apps/api/src/common/config.ts
- .env.example
- apps/api/test/unit/common/config.test.ts
- apps/api/test/unit/modules/assistant/assistant-stubs.ts
- apps/api/test/unit/modules/assistant/assistant.service.test.ts
- apps/api/test/unit/modules/assistant/fake-llm.provider.test.ts
- apps/api/test/assistant-limit.int.test.ts

**Differences from the ticket:**

- `AssistantService` now injects `APP_CONFIG` (for `AI_TIMEOUT_MS`) as a 4th constructor argument; the unit tests pass a `stubConfig()` from `assistant-stubs.ts` (no assertion changed). `config.test.ts` TC-7.3's expected defaults gained `AI_TIMEOUT_MS: 15_000`.
- Besides passing the signal, the service races each model call against the deadline and checks `signal.throwIfAborted()` before each call, so a provider that ignores its signal, or a deadline that passes during a tool query, still ends the question at `AI_TIMEOUT_MS`. A non-`LlmUnavailableError` thrown by the provider after the deadline is also treated as `timeout`; before it, it propagates (500 `INTERNAL_ERROR`, S07.1's "lets a provider failure propagate" test unchanged).
- The warning is `The model was unavailable (<kind>); answered ASSISTANT_BUSY.`; the error's message is only its kind, and the provider's own error may only travel as `cause`, which is never logged or returned.
- `assistant-limit.int.test.ts` builds a second app with `AI_TIMEOUT_MS=200` (`quickApp`) for the failure tests, so the existing limit tests keep the default deadline; `ask` gained an optional target app.
- `apps/api/CLAUDE.md`'s `assistant` module line does not mention the deadline or `LlmUnavailableError`; this agent may edit no document but its ticket, so the architect may want to add it.
