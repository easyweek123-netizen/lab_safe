---
id: BE-02
story: S06.2
layer: be
status: done # todo | doing | done
depends_on: [BE-01]
covers: [AC5]
updated: 2026-12-14
---

# BE-02 Filters never leak unapproved or deleted content

**Goal:** integration tests prove that no filter finds a pending, rejected or deleted page, or a value that exists only in a pending or rejected update (the filter part of M3). **Contract:** [story.md](../story.md#api-contract)

## Files

- change `apps/api/test/search-leaks.int.test.ts` (filter cases next to the S06.1 text cases, reusing its set-up)

## Constraints

- The update under test changes category, lab room, hazard level, one hazard type and one protective equipment item, so every filter has a value only the update holds; the live version's values must differ.
- For each case of AC5, query by every such value, by the live values, and by the new and the live value of one filter together (one value list); assert absence, or the live row exactly once, as five callers with identical bodies.
- Build data through the real routes only (as S06.1 BE-02).
- If a case fails, the fix belongs in `PublishedInstrumentsQuery.search`, noted here.
- Tests titled `S06.2 AC5`.
- Schema change: no.

## Out of scope

The browser (FE-02).

## Implementation notes

**Files changed:**

apps/api/test/search-leaks.int.test.ts
docs/epics/E06-search-filters/S06.2-filters/be/BE-02-filter-leak-tests.md

**Differences from the ticket:**

- No change to `PublishedInstrumentsQuery.search`: every case passed on the first run (joins only through `published_revision_id`, as BE-01).
- Combined new+live uses category only (`HEATING_THERMAL` + `SEPARATION_EVAPORATION`), as the ticket's "one filter together"; the other four filters are each checked alone for update-only and live values.
- Assertions use the page's slug (not an exact full-list equality) so the second published "Fume hood" page, which shares the live category/room/level/hazards/PPE, does not obscure the leak checks.
