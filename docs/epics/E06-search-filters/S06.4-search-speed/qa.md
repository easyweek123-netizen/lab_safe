# QA: S06.4

<!-- qa-engineer. PASS only if pnpm e2e passed and no blocker or major bug is open. -->

## Run 1 · 2026-12-14 · verdict: PASS

`pnpm e2e`: 114 passed

| Check | Role | Result | Screenshot |
| ----- | ---- | ------ | ---------- |
| AC1 seed ≥ 50 published pages once per run | setup | ✅ | — |
| AC2 idempotent seed check | setup | ✅ | — |
| AC2 `pnpm qa:serve` seeds before "QA server:" is printed | setup | ✅ | — |
| AC3 AC4 desktop: 20 timed searches, p95 printed, within limits | anonymous | ✅ | — |
| AC3 AC4 mobile: 20 timed searches, p95 printed, within limits | anonymous | ✅ | — |

**p95 this run:**
- Desktop — M2 p95 291 ms (limit 1 s) · M1 p95 851 ms (limit 3 s)
- Mobile — M2 p95 173 ms (limit 1 s) · M1 p95 361 ms (limit 3 s)

**Reference p95 from FE-01 (architect review):**
- Desktop — M2 p95 253 ms · M1 p95 379 ms
- Mobile — M2 p95 154 ms · M1 p95 309 ms

Both widths are well under the limits. No bugs found.
