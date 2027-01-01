# Review: S06.5

<!-- architect. blocker: an acceptance criterion broken, a refused role gets in, data lost or leaked, a test weakened.
     major: a named rule, edge case or screen state wrong, or a criterion without a real test.
     minor: anything else; it becomes a known gap. -->

## Round 1 · 2026-12-14 · verdict: APPROVE

`pnpm verify`: ✅ (reported by the main session). Lighthouse mobile a11y (FE-02 notes): search with Filters open = 100; safety page with hazards/PPE/pictograms = 100.

No blocker or major is open. No findings.

Also checked:

- **AC1** Lighthouse run recorded in FE-02 (before/after both 100; no Lighthouse-driven layout fixes). Scores for `qa.md` are left for the qa-engineer as the story says. No Lighthouse/axe dependency added.
- **AC2** `e2e/tests/accessibility.spec.ts` (`S06.5 AC2`): keyboard-only Tab/type/Enter/Space; visible focus via `expectFocusVisible` / `tabTo`; "Filters (1)" → "Filters (2)" after two Category + one Hazard level, still "(2)" after untick; "Filters" after Clear all with focus on the disclosure; `status` count unchanged while focus stays on the control; opens the seeded result with Enter.
- **AC3** `PictogramList` and `HazardsSection`: GHS `img` alt = list label; printed name `aria-hidden`. Photos keep `Photo of <name>` (search rows and `SafetyPageView`). Hazard level/hazards as words (`HazardLevelBadge`, glance lists). Tests titled `S06.5 AC3` in `SafetyPageView.test.tsx`, `hazards-emergency.test.tsx`, `SearchPage.test.tsx`. S04.1 AC5 pictogram test updated to named symbols (not weakened).
- **AC4 / AC5** `PhotoField`: `aria-disabled` while uploading (not `disabled`); form `photoId` error outside the live region; own refusals stay in `aria-live`. Component tests on `PhotoField`, new-page, edit and fix forms; e2e keyboard refused (oversize) file on the new-page form (`S06.5 AC4`).
- **AC6** `accessibility.spec.ts` (`S06.5 AC6`): anonymous, another contributor and admin see no "Suggest an update" link or button on `/instruments/<slug>` (S05.1 F2). Public page has no such control.
- **AC7** `every-screen-375.spec.ts` (`S06.5 AC7`, mobile project only): every screen listed in the story, including `/` filters closed and open with a value in every group, pending `/contribute` notice, and admin Delete page open; `hasNoHorizontalScroll` named per screen.
- **Design / contract:** no API or schema change. Ticket notes (edit/fix AC5 via server `fields: photoId`, shared keyboard helpers, no Tailwind layout fixes) match the code.

Where to look first: `apps/web/src/components/safety-page-form/PhotoField.tsx`, `apps/web/src/components/safety-page-view/PictogramList.tsx`, `e2e/tests/accessibility.spec.ts`, `e2e/tests/every-screen-375.spec.ts`
