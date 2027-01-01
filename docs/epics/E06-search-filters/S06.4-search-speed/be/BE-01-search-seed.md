---
id: BE-01
story: S06.4
layer: be
status: done # todo | doing | done
depends_on: []
covers: [AC1, AC2]
updated: 2026-12-14
---

# BE-01 Seed 50 published pages on the test copy

**Goal:** `pnpm e2e` and `pnpm qa:serve` start with at least 50 realistic published pages with photos, created through the running test app's API. **Contract:** [story.md](../story.md#api-contract)

## Files

- create `e2e/helpers/search-seed.ts` (the page list and the seeding steps)
- create `e2e/tests/search-seed.setup.ts`
- change `e2e/playwright.config.ts` (a `seed` setup project; `desktop` and `mobile` depend on it)
- change `e2e/qa-serve.ts` (runs the seed after the app answers, before printing the address)
- create `e2e/fixtures/instrument-photo.jpg` (the realistic photo)
- change `e2e/helpers/review.ts` only to share the request-context steps (no behaviour change for existing specs)
- change `apps/web/CLAUDE.md` ("Tests": the seed and what specs may assume about it)

## Constraints

- E06-D4: only HTTP calls to `TEST_BASE_URL` (the copy on `labsafe_test`); no SQL, no TypeORM, no change to `prepare-test-db.ts`, no `DATABASE_URL`. Never point it at another address.
- One fixed seed contributor (an `@labsafe.test` address) approved by the setup admin from `e2e/test-env.ts`; every page submitted by it and approved by the setup admin with the preview's `version`.
- The page list covers what AC1 lists; names, manufacturers and models are realistic lab instruments and pairwise distinct, so each can be found alone; nothing contains "Rotary evaporator" or "Büchi".
- Idempotent: if the first seeded page is already found by `GET /api/instruments`, the seed does nothing.
- A failure stops with the name of the page and the status; the setup project's timeout is long enough for 50 uploads (about 2 minutes).
- `qa-serve.ts` keeps its states and messages; a seed failure stops the server with one line and exit code 1.
- The fixture: about 1600 px on its longer side, at least 200 KB after the server's re-encoding, committed once; the other specs keep `instrument.jpg`.
- Tests titled `S06.4 AC<n>`: the setup test (AC1) and a check that the seeded count, coverage and idempotency hold through the API (AC1, AC2).
- Schema change: no.

## Out of scope

The timed test (FE-01); the development database.

## Implementation notes

**Files changed:**

- `e2e/helpers/search-seed.ts`
- `e2e/tests/search-seed.setup.ts`
- `e2e/playwright.config.ts`
- `e2e/qa-serve.ts`
- `e2e/fixtures/instrument-photo.jpg`
- `e2e/helpers/review.ts`
- `apps/web/CLAUDE.md`
- `docs/epics/E06-search-filters/S06.4-search-speed/be/BE-01-search-seed.md`

**Differences from the ticket:**

- Exported `newApiContext`, `expectOk`, `setupAdminApi` and `pageContent` from `review.ts`, and extended `ApiPageOptions` with optional `pictograms`, `noSignificantHazards` and `standardLabAttireOnly` (defaults preserve existing behaviour) so the seed can reuse the same content builder.
- Seed project timeout set to 180 s (ticket said about 2 minutes) for headroom with 50 large photo uploads.
- `desktop` / `mobile` use `testIgnore` for the setup file so they do not re-run the seed tests.
