---
id: BE-02
story: S07.4
layer: be
status: done # todo | doing | done
depends_on: [BE-01]
covers: [AC4, AC5]
updated: 2026-12-27
---

# BE-02 The test copy with the real model, and the assistant seed

**Goal:** `pnpm qa:serve:ai` runs the test copy with the user's key, read by the script itself, and every test copy holds the unapproved and deleted pages the M6 check asks about. **Contract:** [story.md](../story.md#api-contract)

## Files

- create `e2e/helpers/test-server.ts` (start the built app with an environment, wait for health, run the seeds, stop) and change `e2e/qa-serve.ts` to use it (`--real-ai` flag)
- create `e2e/helpers/real-ai-env.ts` (reads a given `.env` path with `util.parseEnv`, returns only the `AI_` settings or the "needs AI_API_KEY" refusal) and `e2e/check-real-ai.ts` (exits 1 with the message, run before the build)
- create `e2e/helpers/assistant-seed.ts`; change `e2e/tests/search-seed.setup.ts` (runs it after the search seed)
- change `package.json` (`qa:serve:ai`: the key check, then build, `test:db:prepare`, `qa-serve.ts --real-ai`)
- create `e2e/tests/real-ai-env.spec.ts` (temporary `.env` files: none, no key, a key; only `AI_` names returned) and extend the setup test for AC5
- change `apps/web/CLAUDE.md` ("Tests": the assistant seed)

## Constraints

- E07-D6: the script, not an agent, reads `.env`; only `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL` are taken and `AI_PROVIDER` is set to `openai-compatible`; every other setting comes from `TEST_ENV`, so the database is always `labsafe_test`. Tests pass their own temporary file, never the repository's `.env`.
- Never print or log the key; the refusal names only the setting.
- `qa-serve.ts` keeps its states, messages and exit codes; without `--real-ai` it behaves as before (stand-in model).
- The seed as E06-D4: only HTTP calls to `TEST_BASE_URL`, refusing any other address; idempotent; each page with a unique, stable token in its name and text, exported for the eval questions.
- Tests titled `S07.4 AC<n>`.
- Schema change: no.

## Out of scope

The eval itself (BE-03).

## Implementation notes

**Files changed:**

- e2e/helpers/test-server.ts
- e2e/qa-serve.ts
- e2e/helpers/real-ai-env.ts
- e2e/check-real-ai.ts
- e2e/helpers/assistant-seed.ts
- e2e/helpers/search-seed.ts
- e2e/tests/search-seed.setup.ts
- e2e/tests/real-ai-env.spec.ts
- package.json
- apps/web/CLAUDE.md

**Differences from the ticket:**

- `e2e/helpers/search-seed.ts` changed, which is not in the ticket's file list: its contributor step is exported as `seedContributorApi(account)` (default the search seed's account, so the search seed is unchanged), and the assistant seed uses it with its own account `assistant.seed@labsafe.test`.
- `check-real-ai.ts` takes the command and, optionally, the `.env` path: `tsx e2e/check-real-ai.ts qa:serve:ai [<path>]`. The path defaults to the repository's `.env`; the spec passes a temporary file. It prints nothing when the key is there. `real-ai-env.ts` already holds `eval:assistant`'s refusal from story AC6 ("… No question was asked."), so BE-03 only calls `check-real-ai.ts eval:assistant`.
- `.env` handling: an empty or blank `AI_API_KEY` counts as none (as in BE-01's config); an empty `AI_BASE_URL` or `AI_MODEL` is left out, so the server's default applies. A missing file is a refusal; any other read error is passed on.
- With `--real-ai`, the shell's `AI_BASE_URL`, `AI_API_KEY` and `AI_MODEL` are dropped before the `.env` values are laid over `TEST_ENV` (`testServerEnv`), so only `.env` sets them. `AI_HOURLY_LIMIT` and `AI_TIMEOUT_MS` keep coming from the shell or the server's defaults, as before. Without `--real-ai` the environment is built exactly as before.
- `qa-serve.ts` keeps its states, messages and exit codes. A seed failure now prints `Search seed failed: …` or `Assistant seed failed: …`. The ready line is `QA server (real AI model): http://localhost:4100` with `--real-ai`.
- The seed is idempotent step by step: each case is read from the seed contributor's `GET /api/submissions/mine`, and only its missing steps run, so a broken run is finished on the next one. A deleted page leaves no row, so that case runs first and counts as done once any other case has a row.
- Tokens (`ASSISTANT_SEED_PAGES`): hidden `quorvantix` (pending new), `varnholt` (rejected new), `draventis` (pending update), `zelmarine` (rejected update), `kestrovane` (deleted); live `lumbrecht` and `ostrevic`. Each version has the token in its name, model, Safe operation and Do NOT texts, no manufacturer, and its own PPE item. `ASSISTANT_SEED_HIDDEN` and `ASSISTANT_SEED_LIVE` list them for BE-03.
- The AC5 check (`assertAssistantSeed`) runs as an anonymous visitor: each hidden token finds nothing in `GET /api/instruments?q=`, appears nowhere in the full list or in any published page's `GET /api/instruments/:slug`, and each hidden version's own address answers 404. The guard is tested through the exported `assertTestCopy(baseUrl)`.
- `real-ai-env.spec.ts` needs no browser or server, but it runs in the `desktop` and `mobile` projects like every spec, so it runs twice.
- The by-hand C2 check and running `pnpm qa:serve:ai` with a real key were not done here: the user has not yet approved it or put a key in `.env`.
