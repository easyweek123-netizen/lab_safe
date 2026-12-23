---
id: FE-02
story: S06.5
layer: fe
status: done # todo | doing | done
depends_on: []
covers: [AC1, AC3]
updated: 2026-12-14
---

# FE-02 Lighthouse run and fixes

**Goal:** the search page and a safety page score at least 90 in Lighthouse accessibility on mobile, and every image is correctly named, each GHS pictogram by its name. **Contract:** [story.md](../story.md#api-contract)

## Files

- change `apps/web/src/components/safety-page-view/PictogramList.tsx`, `SafetyPageView.test.tsx` (pictogram alt)
- change `apps/web/src/components/safety-page-form/HazardsSection.tsx`, `hazards-emergency.test.tsx` (pictogram alt in the checkboxes)
- change the components Lighthouse points at (expected few: `apps/web/src/pages/search/*`, `apps/web/src/components/AppShell.tsx`, `apps/web/index.html`)
- change their `*.test.tsx` for each fix
- change `apps/web/CLAUDE.md` if a rule is added

## Constraints

- Run Lighthouse with `npx lighthouse <url> --only-categories=accessibility --form-factor=mobile` against `pnpm qa:serve` (Playwright's Chromium via `CHROME_PATH` if no Chrome), on `/` with the "Filters" panel open (a URL with an active filter opens it) and on a seeded page with hazards, PPE and pictograms. Do not add Lighthouse or axe to any `package.json`.
- Record the before and after scores and each fix in the implementation notes; the qa-engineer records the final scores in `qa.md`.
- Open question E, decided: each GHS pictogram `img` gets its list label as `alt`, and the printed label next to it gets `aria-hidden="true"`, so it stays visible and is read once; in `HazardsSection` the checkbox's accessible name stays exactly the label. Photos keep "Photo of <name>". Add a component test that every `img` in the result rows, in `SafetyPageView` and in the pictogram checkboxes has the expected alt and that each pictogram's name is in the accessibility tree once (AC3).
- The existing S04.1 AC5 test asserts a decorative symbol: update its assertion and title to the named symbol and note it below; it is not weakened (the name is still shown and checked).
- Fix contrast, names and landmarks in the components, with Tailwind classes only; no visual redesign.
- Tests titled `S06.5 AC<n>`.
- If a fix would change an S06.1–S06.3 acceptance criterion's text, stop and note it here instead.
- Schema change: no.

## Out of scope

The photo field (FE-01); e2e (FE-03).

## Implementation notes

**Lighthouse (mobile, accessibility only) against `pnpm qa:serve`:**

| Page | URL | Before | After |
| --- | --- | --- | --- |
| Search with Filters open | `http://localhost:4100/?hazardLevel=MEDIUM` | 100 | 100 |
| Safety page (hazards, PPE, pictograms) | `http://localhost:4100/instruments/hplc-system-cascade` | 100 | 100 |

Command: `npx lighthouse <url> --only-categories=accessibility --form-factor=mobile --chrome-path="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --chrome-flags="--headless --no-sandbox"`. No failing audits on either page. Empty pictogram `alt=""` already passed Lighthouse's image-alt audit (decorative), so the AC3 rename did not change the scores. No contrast, name or landmark fixes were required in search, AppShell or `index.html`.

**Fixes applied (AC3, open question E):**

- `PictogramList`: each GHS `img` `alt` is the list label; printed name `aria-hidden="true"`.
- `HazardsSection` pictogram checkboxes: same alt / aria-hidden; accessible name stays exactly the label once.
- Photos already used `Photo of <name>` (search rows and `SafetyPageView`); covered by new tests.
- S04.1 AC5 pictogram test updated to named symbols (title and assertions); still checks the printed name is shown.

**Files changed:**

- `apps/web/src/components/safety-page-view/PictogramList.tsx`
- `apps/web/src/components/safety-page-view/SafetyPageView.test.tsx`
- `apps/web/src/components/safety-page-form/HazardsSection.tsx`
- `apps/web/src/components/safety-page-form/hazards-emergency.test.tsx`
- `apps/web/src/components/ghs-symbols.ts`
- `apps/web/src/pages/search/SearchPage.test.tsx`
- `apps/web/CLAUDE.md`
- `docs/epics/E06-search-filters/S06.5-accessibility-mobile/fe/FE-02-lighthouse-fixes.md`

**Differences from the ticket:**

- No Lighthouse-driven changes to search, AppShell or `index.html` (scores already 100).
- AC1 has no component test (Lighthouse is by hand; scores recorded here for the qa-engineer to copy into `qa.md`).
- S04.1 AC5 test title changed from "decorative symbol" to "named symbol" as required; assertion now expects the label as `alt` instead of `""`.
