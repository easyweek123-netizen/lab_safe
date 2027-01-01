# QA: S06.5

<!-- qa-engineer. PASS only if pnpm e2e passed and no blocker or major bug is open. -->

## Run 1 · 2026-12-14 · verdict: PASS

`pnpm e2e`: 121 passed, 1 skipped (desktop `S06.5 AC7 every screen at 375 px` — skipped by design; runs in the `mobile` project only and passed there)

Lighthouse (mobile, accessibility only) run against `pnpm qa:serve` on 2026-12-14:
- `/` with Filters open and `category=HEATING_THERMAL` ticked: **100**
- `/instruments/gas-cylinder-manifold-apex` (hazards: High pressure, Fire; PPE: Safety glasses, Closed-toe shoes; GHS pictograms: Compressed gas, Oxidizing): **100**

| Check | Role | Result | Screenshot |
| ----- | ---- | ------ | ---------- |
| AC1 Lighthouse ≥ 90 on search with filters open and safety page with hazards/PPE/pictograms; both scores recorded | anonymous | ✅ — 100 / 100 | — |
| AC2 Keyboard-only search: Tab to box, Enter, open Filters, tick two category values and one hazard level, untick one category, Clear all, open result; focus visible throughout; Filters (1→2→2→2→Filters) | anonymous | ✅ — e2e `S06.5 AC2` passed (desktop + mobile) | — |
| AC3 Instrument photo alt "Photo of <name>"; each GHS pictogram alt = its name ("Compressed gas", "Oxidizing", "Harmful/irritant (exclamation mark)"); printed pictogram label is `aria-hidden`; hazards shown as words | anonymous | ✅ — verified in browser on `/instruments/gas-cylinder-manifold-apex` and `/instruments/gc-ms-detector-zephyr`; form checkboxes also carry the correct labels | — |
| AC4 "Change photo" focus held after refused file | contributor | ✅ — e2e `S06.5 AC4` passed (desktop + mobile) | — |
| AC5 Missing photo announced once (not by live region) | contributor | ✅ — component test `S06.5 AC5` in `PhotoField.test.tsx` passed (`pnpm verify`) | — |
| AC6 Anonymous visitor, another contributor and an admin do not see "Suggest an update" on a published page | all three roles | ✅ — e2e `S06.5 AC6` passed (desktop + mobile); confirmed in browser as admin on `/instruments/autoclave-steriliser-vulcan` (only "Delete page" shown) | — |
| AC7 Every screen at 375 px has no sideways scroll | all roles | ✅ — e2e `S06.5 AC7` passed (mobile project); desktop project skips this test by design | — |
| 375 px and keyboard | anonymous | ✅ — no sideways scroll and keyboard journey both covered above | — |
| Browser console errors | — | ✅ — no errors on search page, safety page or new-page form | — |
