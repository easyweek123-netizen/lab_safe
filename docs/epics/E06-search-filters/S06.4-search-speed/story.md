---
id: S06.4
epic: E06
title: Find the right page within 3 seconds
type: feature
status: done # draft | building | in-review | qa | done
covers: [NFR1]
points: 3
updated: 2026-12-23
---

# S06.4 Find the right page within 3 seconds

| **Status** | see `status:` above |
| --- | --- |
| **Story points** | see `points:` above |
| **Epic criteria** | C11, C19 |
| **Design** | [design.md](../design.md) |
| **UX/UI designs** | none |
| **Dependencies** | S06.1 (the search page and endpoint) |

## User story

As a student in a hurry at an instrument, I want the right safety page on screen within 3 seconds of searching, so that I read the instructions before I use it, not after.

## Acceptance criteria

- **AC1** Given `pnpm e2e`, When it starts, Then before any spec runs at either width, a setup step creates at least 50 published pages with photos through the test app's API on `labsafe_test`, once per run; if seeding fails, no spec runs and the failure names the page that failed.
  - Seeded by a seed contributor and approved by the setup admin through the real submit and approve routes, so every photo is re-encoded as in production (E06-D4).
  - Every category, lab room and hazard level, every §4.2 hazard type and protective equipment item, a "No significant hazards" page, an attire-only page and pages with GHS pictograms each appear at least once; every page has a manufacturer and a model.
  - No seeded name contains "Rotary evaporator" (the E03 specs keep `/instruments/rotary-evaporator` unpublished) or "Büchi".
  - The seed photo is realistic: about 1600 px on its longer side and at least 200 KB after the server re-encodes it.
  - Running the seed against a database that already has it changes nothing.
- **AC2** Given `pnpm qa:serve`, When the app answers, Then the same seed runs before "QA server: http://localhost:4100" is printed (open question B); the development database is never seeded.
- **AC3** Given the seeded pages, When the timed test runs at 1280 px and at 375 px, Then it performs 20 searches, each chosen so that exactly one seeded page matches, and for each: types the text on `/` (after the first list has loaded), submits with Enter, waits until that page is the top result (M2), opens it, and waits until its h1 and its photo are fully shown (M1); both times are counted from the Enter.
  - The 20 searches mix a name word, a manufacturer, a model and upper case.
  - One warm-up search before the 20 is not counted.
  - Times are taken by checking every animation frame, never with an assertion's back-off polling.
- **AC4** Given the 20 measurements, When the test ends, Then it prints one line per width with the p95 (nearest rank, the 19th of 20 sorted) of M2 and of M1 in milliseconds, and fails if M2 is over 1000 ms or M1 over 3000 ms; a search whose top result is not the expected page fails the test with its text.

## Out of scope

- Speeding up the server or the page beyond what the measurement shows to be needed; a thumbnail size for photos (design "Risks").
- Seeding the development database; replacing the placeholder lab rooms (epic "Out of scope").
- Lighthouse (S06.5).

## API contract

No change. The seed uses the existing routes: `POST /api/auth/login` (the setup admin, and the seed contributor when it already exists), `POST /api/auth/signup`, `POST /api/admin/users/:id/approve`, `GET /api/meta/lists` (the lab room ids), `POST /api/photos`, `POST /api/submissions`, `GET /api/admin/submissions/:id`, `POST /api/admin/submissions/:id/approve`, S06.1's `GET /api/instruments` (the idempotency check) and S04.2's `GET /api/instruments/:slug` (the coverage check).

| Method | Path | Who may call | Request → Response | Errors |
| ------ | ---- | ------------ | ------------------ | ------ |
| GET | /api/instruments | Public | as S06.1 | as S06.1 |

## UI states

No new screen. The timed test uses S06.1's `/` success state and S04.2's `/instruments/:slug`.

| Route | Loading | Empty | Error | Success |
| ----- | ------- | ----- | ----- | ------- |
| `/` | "Searching…" | — | — | the expected page as the first row |

## Approach

- Seed data and steps in `e2e/helpers/search-seed.ts`, run by a Playwright setup project that `desktop` and `mobile` depend on, and by `e2e/qa-serve.ts` once the app answers. Reuse `apiContributor`-style request contexts from `e2e/helpers/review.ts`, without a `TestInfo` (a fixed seed account).
- Timed test `e2e/tests/search-speed.spec.ts`; the percentile helper next to it.

## Tickets

1. [BE-01 Seed 50 published pages on the test copy](be/BE-01-search-seed.md)
2. [FE-01 The timed M1 and M2 test](fe/FE-01-timed-search-test.md)

## Known gaps

## Verification

**GREEN** · 2026-12-14 · Architect review Round 1 APPROVE ([review.md](review.md)), no findings. `pnpm verify` passed. Seed setup (`S06.4 AC1` / `S06.4 AC2`) and timed test (`S06.4 AC3 AC4`) present; measured p95 under limits at both widths (desktop M2 253 ms / M1 379 ms; mobile M2 154 ms / M1 309 ms).

## Changes

- 2026-12-23 · `/complete-epic`, as built: the API contract lists every route the seed calls (also login, the lab rooms and the public page for the coverage check). No acceptance criterion changed.
