---
id: FE-01
story: S06.4
layer: fe
status: done # todo | doing | done
depends_on: [BE-01]
covers: [AC3, AC4]
updated: 2026-12-14
---

# FE-01 The timed M1 and M2 test

**Goal:** `pnpm e2e` measures M2 and M1 over 20 searches at each width, prints their p95 and fails over 1 s or 3 s. **Contract:** [story.md](../story.md#api-contract)

## Files

- create `e2e/tests/search-speed.spec.ts`
- create `e2e/helpers/percentile.ts`
- change `e2e/helpers/search-seed.ts` (export the 20 search texts with their expected page)

## Constraints

- The 20 texts each match exactly one seeded page, also with other specs' pages in the database; mix name words, manufacturers, models and upper case.
- For each: open `/`, wait for the first list, type, then start the clock and press Enter; M2 ends when the first row's link is the expected name; click it; M1 ends when the h1 is the name and its photo is `complete` with `naturalWidth > 0`. Wait with checks that run every animation frame (for example `waitForFunction` with `raf` polling), not `expect` polling.
- One warm-up search first, not counted.
- p95 by nearest rank; print one line per project, for example `M2 p95 412 ms · M1 p95 1180 ms (20 searches, mobile)`.
- Fail if p95 M2 > 1000 ms or p95 M1 > 3000 ms, and with the search text if the top result is wrong.
- Tests titled `S06.4 AC<n>`.
- If the targets are missed, note the measured values here and stop: do not change the server or the page in this ticket.
- Schema change: no.

## Out of scope

Performance work in the app; Lighthouse.

## Implementation notes

**Files changed:**

- `e2e/tests/search-speed.spec.ts`
- `e2e/helpers/percentile.ts`
- `e2e/helpers/search-seed.ts`
- `docs/epics/E06-search-filters/S06.4-search-speed/fe/FE-01-timed-search-test.md`

**Differences from the ticket:**

- One Playwright test covers AC3 and AC4 together (`S06.4 AC3 AC4 …`) so the 20 timed searches run once per width.
- Measured values (pass): desktop `M2 p95 253 ms · M1 p95 379 ms`; mobile `M2 p95 154 ms · M1 p95 309 ms` — both under the 1000 ms / 3000 ms limits; no app or server changes.
