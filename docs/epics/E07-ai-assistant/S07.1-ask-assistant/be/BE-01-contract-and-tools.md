---
id: BE-01
story: S07.1
layer: be
status: done # todo | doing | done
depends_on: []
covers: [AC4]
updated: 2026-12-23
---

# BE-01 Contract and the two reading tools

**Goal:** the shared assistant contract exists, and the assistant can search and read the live versions of published pages, and nothing else. **Contract:** [story.md](../story.md#api-contract)

## Files

- create `packages/shared/src/schemas/assistant.ts` and its test `assistant.test.ts`
- change `packages/shared/src/index.ts` (export it)
- change `apps/api/src/modules/instruments/published-instruments.query.ts` (new `searchText`)
- create `apps/api/src/modules/assistant/safety-page-text.ts` (a `PublishedSafetyPage` as compact text)
- create `apps/api/src/modules/assistant/assistant-tools.ts` (`search_safety_pages`, `get_safety_page`; parses their arguments)
- create `apps/api/src/modules/assistant/assistant.module.ts` (imports `InstrumentsModule`, provides `AssistantTools`) and change `apps/api/src/app.module.ts` (imports it)
- create `apps/api/test/unit/modules/assistant/safety-page-text.test.ts`
- create `apps/api/test/assistant-tools.int.test.ts`

## Constraints

- E07-D1: both tools read only through `PublishedInstrumentsQuery`; `searchText` joins as `search` does (through `published_revision_id`, `APPROVED`) and takes no caller. The read reuses `findBySlug`; a 404 there becomes the "No published safety page has this address." result, not an exception.
- `searchText`: one statement; any word of the query (a bound `plainto_tsquery('english', …)` turned into OR), against a `to_tsvector('english', …)` built per query: name, manufacturer, model weighted highest, then hazard types and PPE items as words with their notes, then description and the guideline and emergency text; `ts_rank`, then `lower(name)`, slug; at most 5 `{ slug, name }`. No column, no index, no migration (E07-D3). Never concatenate the query into SQL.
- Tool arguments parsed with Zod: `query` trimmed, 1–200; `slug` with the shared `InstrumentSlugParam`. Invalid arguments give a short error result for the model.
- `safety-page-text.ts` is pure, uses the shared list labels, and leaves out `lastApproved` and `photoId` (AC4 list in the story).
- The module has no controller yet (BE-03 adds it); integration tests reach the tools with `app.get(AssistantTools)` on `createTestApp()`. No circular import: `InstrumentsModule` keeps importing no feature module.
- Integration tests titled `S07.1 AC4`: ranking and the 5 cap, match on a guideline word and a PPE word, a pending and a rejected new page never returned, the stop-word query, unknown slug.
- Schema change: no.

## Out of scope

The loop and the model (BE-02); the endpoint (BE-03); the full R1 cases (S07.2).

## Implementation notes

**Files changed:**

- packages/shared/src/schemas/assistant.ts
- packages/shared/src/schemas/assistant.test.ts
- packages/shared/src/index.ts
- apps/api/src/modules/instruments/published-instruments.query.ts
- apps/api/src/modules/assistant/safety-page-text.ts
- apps/api/src/modules/assistant/assistant-tools.ts
- apps/api/src/modules/assistant/assistant.module.ts
- apps/api/src/app.module.ts
- apps/api/test/unit/modules/assistant/safety-page-text.test.ts
- apps/api/test/assistant-tools.int.test.ts

**Differences from the ticket:**

- `AssistantTools` has two methods for BE-02: `searchSafetyPages(args: unknown)` → `{ text, results: AssistantSource[] }` and `getSafetyPage(args: unknown)` → `{ text, source: AssistantSource | null }`. `text` is what the model gets: the results as JSON, "No published safety page matches this search.", the page text, "No published safety page has this address.", or a short "Invalid arguments: …" line. `source` is set only when a page was really read, for BE-02's "read" set. The arguments are the already-decoded JSON object; decoding the model's argument string is BE-02's.
- `searchText(text)` is one raw, parameterised statement (`$1` only; the limit 5 is the constant `SEARCH_TEXT_LIMIT`). The OR query is `replace(plainto_tsquery('english', $1)::text, ' & ', ' | ')::tsquery`. Weights: A name, manufacturer, model; B hazard and PPE codes as words (`_` → space) with their notes; C description, the four guideline sections and the emergency phone. The emergency equipment locations, the responsible person and the training text are not searched (the ticket does not list them), but they are in the read text.
- The page text starts with `Safety page: <slug>` so the model can cite what it read, and says "not given" for an empty manufacturer or model and "none" for no pictograms. The lab room reads `<name> (<code>)`, as on the public page.
- The shared tests also check the contract for AC2, AC3, AC5, AC6 and AC7 (schema level only; the endpoint tests are BE-03's).
- `apps/api/CLAUDE.md`'s module list does not mention `assistant` yet; this ticket may not edit documents other than itself.
