---
id: BE-01
story: S06.1
layer: be
status: done # todo | doing | done
depends_on: []
covers: [AC1, AC2, AC3, AC4, AC11]
updated: 2026-12-11
---

# BE-01 Search endpoint

**Goal:** `GET /api/instruments` returns the published pages whose live name, manufacturer or model contains the text, alphabetically, the same for everyone. **Contract:** [story.md](../story.md#api-contract)

## Files

- change `packages/shared/src/schemas/instruments.ts`, `instruments.test.ts` (`SEARCH_TEXT_MAX`, `InstrumentSearchQuery`, `InstrumentSearchResult`, `InstrumentSearchResults`)
- create `apps/api/src/modules/instruments/like-pattern.ts`, `apps/api/test/unit/modules/instruments/like-pattern.test.ts`
- create `apps/api/src/modules/instruments/instrument-search-result.response.ts`
- change `apps/api/src/modules/instruments/published-instruments.query.ts` (`search`)
- change `apps/api/src/modules/instruments/instruments.controller.ts` (`@Get()`)
- create `apps/api/test/search.int.test.ts`
- change `apps/api/CLAUDE.md` (module list: search in `instruments`)

## Constraints

- Design "Data models" and E06-D1: one query from `instruments`, joined to the revision through `published_revision_id` with `status = 'APPROVED'` (as `findBySlug`), and to its lab room; select only the five result fields; `ORDER BY lower(name), slug`; no limit; no query in a loop.
- The text is bound as a parameter to `ILIKE … ESCAPE '\'` on name, manufacturer and model (null manufacturer or model simply doesn't match); `likePattern` escapes `\`, `%` and `_` and wraps in `%`. Never build SQL from the text.
- `q` stays one string even though S06.2's filters will accept repeated keys (E06-D5); Express 5's default `simple` query parser gives an array for a repeated key, and that array is refused for `q`.
- The controller parses the query with `new ZodValidationPipe(InstrumentSearchQuery)`, takes no `@CurrentUser()`, and returns `search`'s result; the class stays `@Public()`.
- Output through `toInstrumentSearchResult` (the "Output" rule); no author, approver, note, version or date.
- No index: E06-D2 records the exception; do not add a migration.
- Tests titled `S06.1 AC<n>`: shared schema trims, drops only-spaces text, refuses 201 characters and `q` given twice, an array (AC2, AC11); `likePattern` unit cases (AC3); integration: order and fields, pending and rejected new pages absent from "list all" (AC1), case and manufacturer and model matches, only spaces = all (AC2), `%`, `_`, `\` (AC3), empty list for "zzz" and for an empty database (AC4), 400 for 201 characters and repeated `q` (AC11).
- Schema change: no.

## Out of scope

Filters (S06.2); the update, rejection, approval, deletion-request and delete cases (BE-02); the web (FE-01).

## Implementation notes

**Files changed:**

- packages/shared/src/schemas/instruments.ts
- packages/shared/src/schemas/instruments.test.ts
- apps/api/src/modules/instruments/like-pattern.ts
- apps/api/src/modules/instruments/instrument-search-result.response.ts
- apps/api/src/modules/instruments/published-instruments.query.ts
- apps/api/src/modules/instruments/instruments.controller.ts
- apps/api/test/unit/modules/instruments/like-pattern.test.ts
- apps/api/test/search.int.test.ts
- apps/api/CLAUDE.md

**Differences from the ticket:**

- `PublishedInstrumentsQuery` now also injects the `Instrument` repository (already in `InstrumentsModule`'s `forFeature`), so `search` starts from `instruments` as the constraint says. `LabRoom` is used only as a join target in the query builder; it is not added to `forFeature` here (the design adds it for S06.2's room check).
- The mapper takes a flat raw row (`InstrumentSearchRow`, from `getRawMany`) instead of an entity, because only the five fields are selected.
- `q` is trimmed before the 200-character check, so 200 characters with surrounding spaces are accepted. Any array for `q` is refused, not only two values.
- No migration and no index (E06-D2).
