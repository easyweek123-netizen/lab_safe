# Review: S06.4

<!-- architect. blocker: an acceptance criterion broken, a refused role gets in, data lost or leaked, a test weakened.
     major: a named rule, edge case or screen state wrong, or a criterion without a real test.
     minor: anything else; it becomes a known gap. -->

## Round 1 · 2026-12-14 · verdict: APPROVE

`pnpm verify`: ✅ (reported by the main session). Timed e2e (FE-01 notes): desktop M2 p95 253 ms / M1 p95 379 ms; mobile M2 p95 154 ms / M1 p95 309 ms — under 1000 ms / 3000 ms.

No blocker or major is open. No findings.

Also checked:

- **AC1** `e2e/tests/search-seed.setup.ts` (`S06.4 AC1`) runs in a Playwright `seed` project that `desktop` and `mobile` depend on; `seedSearchPages` publishes 50 pages through `POST /api/photos`, `POST /api/submissions` and `approveThroughApi` (preview `version`) as a fixed `@labsafe.test` contributor approved by the setup admin (E06-D4). Failures name the page; `assertSeedCoverage` checks count ≥ 50, every category / hazard type / PPE / hazard level, ≥ 4 lab rooms, no-hazards and attire-only pages, pictogram pages, manufacturer+model, and bans "Rotary evaporator" / "Büchi". Fixture `instrument-photo.jpg` is 1600×1200; re-encoded at quality 80 is ~562 KB (≥ 200 KB). Idempotent skip when the first seeded name is already listed.
- **AC2** `qa-serve.ts` calls `seedSearchPages` after health is OK and before printing `QA server: …`; `seedSearchPages` refuses any `TEST_BASE_URL` other than the test copy on `:4100`. Setup test `S06.4 AC2` re-runs the seed and coverage through the API (idempotent).
- **AC3 / AC4** `e2e/tests/search-speed.spec.ts` (`S06.4 AC3 AC4`): warm-up then 20 timed searches from `TIMED_SEARCHES` (name words, manufacturers, models, upper case; each text matches exactly one seeded page); M2/M1 from Enter with `waitForFunction` `{ polling: 'raf' }`; p95 via `percentileNearestRank` (nearest rank; 19th of 20); prints one line per project and fails over the limits or a wrong top result. Runs at 1280 and 375 via the two projects.
- **Design:** no API/schema change; no app performance work; seed only on `labsafe_test` (E06-D4). Ticket notes (exported `review.ts` helpers, 180 s seed timeout, combined AC3/AC4 title) match the code.

Where to look first: `e2e/helpers/search-seed.ts`, `e2e/tests/search-speed.spec.ts`, `e2e/qa-serve.ts`
