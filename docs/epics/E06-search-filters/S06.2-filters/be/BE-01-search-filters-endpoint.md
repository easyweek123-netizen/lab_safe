---
id: BE-01
story: S06.2
layer: be
status: done # todo | doing | done
depends_on: []
covers: [AC4, AC6]
updated: 2026-12-13
---

# BE-01 Filters on the search endpoint

**Goal:** the five filters, each with one or several values, narrow `GET /api/instruments`: any value within a filter, every filter and the text together; any value outside its list is refused. **Contract:** [story.md](../story.md#api-contract)

## Files

- change `packages/shared/src/schemas/instruments.ts`, `instruments.test.ts` (`FILTER_VALUES_MAX`, the five filters)
- change `apps/api/src/modules/instruments/published-instruments.query.ts` (filters, room check)
- change `apps/api/src/modules/instruments/instruments.module.ts` (`LabRoom` in `forFeature`)
- create `apps/api/test/search-filters.int.test.ts`

## Constraints

- Shared enums only (`Category`, `HazardType`, `ProtectiveEquipmentItem`, `HazardLevel` from `lists.ts`) and `z.uuid()`; no second copy of a list (I5).
- Query shape (E06-D5): each filter accepts one value (a string) or a repeated key (an array, as Express 5's default `simple` parser gives it) and comes out as a list of 1 to `FILTER_VALUES_MAX` values without duplicates. One bad value, an empty value or too many values fails the whole query. Do not switch the app to the `extended` query parser, and accept no `[]` or comma syntax. `q` stays one value (S06.1 AC11 keeps passing).
- Any value within a filter, every filter and the text together: category, room and level are `IN (…)` on the published revision's columns; hazard and protective equipment are `EXISTS … IN (…)` on the published revision's child rows, so a page matching two values is listed once. Still one search statement, all values bound, no loop.
- Unknown room ids are refused with `AppException(400, 'VALIDATION_FAILED', …)` and `fields: [{ path: 'labRoomId', … }]` after one primary-key lookup of all given ids, before searching, also when other given ids exist (open question F).
- Tests titled `S06.2 AC<n>`: schema: one value becomes a list, two values, duplicates once, the cap, and a refusal for each AC6 example (AC4, AC6); integration: each filter with one and with two values and all five together, a page with both values listed once, the hazard and PPE semantics with "No significant hazards" and attire-only pages (AC4); 400 with no items for every AC6 example (AC6).
- Schema change: no.

## Out of scope

The leak cases (BE-02); the web (FE-01).

## Implementation notes

**Files changed:**

- `packages/shared/src/schemas/instruments.ts`
- `packages/shared/src/schemas/instruments.test.ts`
- `apps/api/src/modules/instruments/published-instruments.query.ts`
- `apps/api/src/modules/instruments/instruments.module.ts`
- `apps/api/src/modules/instruments/instruments.controller.ts` (comment only)
- `apps/api/test/search-filters.int.test.ts`

**Differences from the ticket:**

- Also touched `instruments.controller.ts` only to note that a bad filter is 400; behaviour was already driven by the shared schema pipe.
