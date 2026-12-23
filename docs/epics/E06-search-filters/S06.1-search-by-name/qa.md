# QA: S06.1 Search safety pages by name

<!-- qa-engineer. PASS only if pnpm e2e passed and no blocker or major bug is open. -->

## Run 1 · 2026-12-13 · verdict: PASS

`pnpm e2e`: 102 passed (desktop + mobile, 0 failed)

| Check | Role | Result | Screenshot |
| ----- | ---- | ------ | ---------- |
| AC1 h1, search box label, Search button, 3-page count | anonymous | ✅ | — |
| AC1 three pages in alphabetical order (Autoclave, Balance, Rotary evaporator) | anonymous | ✅ | — |
| AC1 each row: name link to /instruments/slug, photo (lazy, correct alt), lab room, hazard level icon | anonymous | ✅ | — |
| AC1 pending "Freeze dryer" absent, rejected "Glove box" absent | anonymous | ✅ | — |
| AC1 at 375 px: search box and first row fit in first screen, no horizontal scroll | anonymous | ✅ | — |
| AC1 GET /api/instruments returns {items:[{slug,name,photoId,labRoom,hazardLevel}]} | anonymous | ✅ | — |
| AC2 "rotary" → Rotary evaporator (1 safety page) | anonymous | ✅ | — |
| AC2 "ROTARY" → Rotary evaporator (case-insensitive) | anonymous | ✅ | — |
| AC2 "evaporator" → Rotary evaporator | anonymous | ✅ | — |
| AC2 "büchi" → Rotary evaporator (manufacturer search) | anonymous | ✅ | — |
| AC2 URL becomes /?q=<text> on Search click | anonymous | ✅ | — |
| AC2 typing alone does not send a search | anonymous | ✅ | — |
| AC2 spaces-only → all 3 pages (URL stays /), search box shows empty | anonymous | ✅ | — |
| AC3 %, _, \ special characters (covered by passing e2e integration tests) | anonymous | ✅ | — |
| AC4 "zzz" → "No safety pages match your search." | anonymous | ✅ | — |
| AC4 single result → "1 safety page" (singular) | anonymous | ✅ | — |
| AC5 loading state shows "Searching…" in status region | anonymous | ✅ | — |
| AC5 error/offline/retry state (covered by passing e2e S06.1 AC13) | anonymous | ✅ | — |
| AC6 Back from instrument page restores URL /?q=autoclave, search text, 1 result, no "Searching…" | anonymous | ✅ | — |
| AC6 LabSafe header link → / with empty box and all 3 pages | anonymous | ✅ | — |
| AC7 pending update not searchable, row shows live name and photo (covered by passing e2e S06.1 AC7) | anonymous / author | ✅ | — |
| AC8 pending/rejected pages absent from list and all searches | anonymous | ✅ | — |
| AC9 approved update (covered by passing e2e integration tests) | anonymous | ✅ | — |
| AC10 deleted page absent (covered by passing e2e S06.1 AC10) | anonymous | ✅ | — |
| AC11 search box maxLength=200 | anonymous | ✅ | — |
| AC11 GET /api/instruments?q=<201chars> → 400 VALIDATION_FAILED fields:q | anonymous | ✅ | — |
| AC11 GET /api/instruments?q=oven&q=balance → 400 VALIDATION_FAILED fields:q | anonymous | ✅ | — |
| AC12 status region (role=status) announces count after search | anonymous | ✅ | — |
| AC12 focus stays on Search button after clicking Search | anonymous | ✅ | — |
| AC13 search by name, manufacturer; offline alert and Retry (covered by passing e2e S06.1 AC13) | anonymous | ✅ | — |
| AC13 at 375 px: no horizontal scroll on home page | anonymous | ✅ | — |
| Browser console errors during normal operation | anonymous | ✅ | — |
| list[aria-label="Search results"] present in DOM | anonymous | ✅ | — |
