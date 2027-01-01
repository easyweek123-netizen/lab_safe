# QA: S06.2

<!-- qa-engineer. PASS only if pnpm e2e passed and no blocker or major bug is open. -->

## Run 1 · 2026-12-14 · verdict: PASS

`pnpm e2e`: 108 passed (desktop + mobile, 0 failed)

| Check | Role | Result | Screenshot |
| --- | --- | --- | --- |
| AC1 Filters button closed (`aria-expanded` false) on load | anonymous | ✅ | — |
| AC1 Panel opens with five fieldset groups: Category, Lab room, Hazard type, Protective equipment, Hazard level | anonymous | ✅ | — |
| AC1 All eight categories in PRD order, unchecked | anonymous | ✅ | — |
| AC1 Lab rooms loaded as "Name (CODE)" with all four seeded rooms | anonymous | ✅ | — |
| AC1 Fifteen hazard types in PRD order, unchecked | anonymous | ✅ | — |
| AC1 Fourteen protective equipment items in PRD order, unchecked | anonymous | ✅ | — |
| AC1 Hazard level: Low / Medium / High only, unchecked | anonymous | ✅ | — |
| AC1 Panel opens on load when address contains active filter | anonymous | ✅ | — |
| AC1 Pressing Filters again closes the panel | anonymous | ✅ | — |
| AC2 Ticking a category filters results immediately (1 of 5 shown) | anonymous | ✅ | — |
| AC2 URL updates with `?category=HEATING_THERMAL` on tick | anonymous | ✅ | — |
| AC2 "Filters (1)" shown with one active filter | anonymous | ✅ | — |
| AC2 "Clear all" appears as first panel control when filter active | anonymous | ✅ | — |
| AC2 e2e: OR within filter, AND across filters, address repeated keys | anonymous | ✅ | — |
| AC3 "Clear all" clears all filters, navigates to `/`, shows all 5 results | anonymous | ✅ | — |
| AC3 "Filters" (no count) after Clear all | anonymous | ✅ | — |
| AC3 Focus moves to "Filters" button after Clear all | anonymous | ✅ | — |
| AC3 "Clear all" hidden when no filter active | anonymous | ✅ | — |
| AC4 Hazard/PPE filter logic (integration tests: passed) | anonymous | ✅ | — |
| AC5 Pending update's new category not listed (e2e: passed) | anonymous | ✅ | — |
| AC6 `?category=LAB` (bad value) → alert "Couldn't load, try again." with Retry | anonymous | ✅ | — |
| AC6 "Clear all" on bad-value URL → navigates to `/`, shows all results | anonymous | ✅ | — |
| AC7 Focus stays on ticked checkbox (states: active, focused after click) | anonymous | ✅ | — |
| AC8 e2e journey at 1280 px: Filters closed on load, Back restores, Clear all | anonymous | ✅ | — |
| AC8 e2e journey at 375 px: same journey, no sideways scroll | anonymous | ✅ | — |
| 375 px: no horizontal scroll with filters closed | anonymous | ✅ | — |
| 375 px: no horizontal scroll with filter panel open | anonymous | ✅ | — |
| 375 px: search box fully in viewport without scrolling | anonymous | ✅ | — |
| 375 px: first result fully in viewport without scrolling | anonymous | ✅ | — |
| Keyboard: all 44 checkboxes have tabIndex 0 and are focusable | anonymous | ✅ | — |
| Keyboard: Filters button and checkboxes have `focus-visible:outline-blue-700` | anonymous | ✅ | — |
| Browser console: no errors after full filter journey | anonymous | ✅ | — |
| Five fieldset groups with legend elements in ARIA tree | anonymous | ✅ | — |
