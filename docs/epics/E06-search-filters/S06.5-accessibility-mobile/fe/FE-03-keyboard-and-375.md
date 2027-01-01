---
id: FE-03
story: S06.5
layer: fe
status: done # todo | doing | done
depends_on: [FE-01, FE-02]
covers: [AC2, AC6, AC7]
updated: 2026-12-14
---

# FE-03 Keyboard, author-only action and 375 px checks

**Goal:** browser tests prove the student's keyboard-only search journey, that only the author can suggest an update, and that no screen scrolls sideways at 375 px. **Contract:** [story.md](../story.md#api-contract)

## Files

- create `e2e/tests/accessibility.spec.ts` (AC2, AC6)
- create `e2e/tests/every-screen-375.spec.ts` (AC7)
- change `e2e/helpers/search.ts` (reuse the focus-visible check from S06.3)

## Constraints

- AC2: only `keyboard.press` and `keyboard.type` after `/` opens; tick and untick checkboxes with Space; check the visible focus on each control reached; check the `status` text and the "Filters (n)" text after the search and after each tick, untick and "Clear all", and that `document.activeElement` did not move (except to "Filters" after "Clear all"); use a seeded page's unique name and values it has, so the results stay non-empty.
- AC6: one published page by an `apiContributor`; check its public page as an anonymous visitor, as a second approved contributor and as the setup admin; no link or button named "Suggest an update".
- AC7: runs only in the `mobile` project (skip elsewhere); builds the pages it needs through the API (a pending, a rejected, an updated page and a deletion request); visits every screen listed in the story, opening the live version, the delete confirmation and the filter panel (with values ticked in every group) where named, and asserts `hasNoHorizontalScroll` on each, naming the screen on failure.
- Every test uses its own accounts and unique page names.
- Tests titled `S06.5 AC<n>`.
- Schema change: no.

## Out of scope

Lighthouse (FE-02). A screen found to scroll sideways is fixed here with Tailwind classes only, each fix noted below; anything larger is noted and stops the ticket.

## Implementation notes

**Files changed:**

- `e2e/tests/accessibility.spec.ts`
- `e2e/tests/every-screen-375.spec.ts`
- `e2e/helpers/search.ts`
- `e2e/tests/search-delete.spec.ts`
- `docs/epics/E06-search-filters/S06.5-accessibility-mobile/fe/FE-03-keyboard-and-375.md`

**Differences from the ticket:**

- Added `searchForByKeyboard` and `resultsStatus` to `e2e/helpers/search.ts` (alongside the existing `expectFocusVisible` / `tabTo`) so AC2 and S06.3 share one keyboard search helper; `search-delete.spec.ts` now imports it instead of keeping a local copy.
- AC2 uses the first seeded page (`FIRST_SEED_NAME` / Analytical balance XA): Category Analytical + Heating (OR) and Hazard level Low, so results stay non-empty while "Filters (2)" is shown after three ticks and after unticking Heating.
- No Tailwind layout fixes were needed; every AC7 screen already passed `hasNoHorizontalScroll` at 375 px.
