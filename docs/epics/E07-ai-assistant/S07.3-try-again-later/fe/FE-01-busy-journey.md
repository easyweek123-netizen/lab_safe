---
id: FE-01
story: S07.3
layer: fe
status: done # todo | doing | done
depends_on: [BE-01, BE-02]
covers: [AC1, AC7]
updated: 2026-12-23
---

# FE-01 "Try again later" in the browser

**Goal:** the screen shows "The assistant is busy. Try again later." for 429 `ASSISTANT_BUSY`, and `pnpm e2e` shows that search and the safety pages keep working when the model fails. **Contract:** [story.md](../story.md#api-contract)

## Files

- change `apps/web/src/pages/assistant/AssistantPage.test.tsx` (a 429 `ASSISTANT_BUSY` answer from MSW shows the `alert`, no answer, no note)
- create `e2e/tests/assistant-busy.spec.ts`
- change `apps/web/src/pages/assistant/…` only if the test finds the `alert` missing for this code

## Constraints

- e2e: ask with `[[fake:provider-error]]` in the browser, see the `alert`; then search a seeded page on `/` and open it (AC7); at both widths.
- Do not drive the real limit in e2e: the count is shared by every spec of the run (AC1 in the browser is checked by hand, see the story).
- Tests titled `S07.3 AC<n>`.
- Schema change: no.

## Out of scope

The limit's server logic (BE-01).

## Implementation notes

**Files changed:**

- apps/web/src/pages/assistant/AssistantPage.test.tsx
- e2e/tests/assistant-busy.spec.ts
- apps/web/CLAUDE.md

**Differences from the ticket:**

- No page code changed: the busy `alert` already covered 429 `ASSISTANT_BUSY` (S07.1 FE-01). The two new component tests (`S07.3 AC1`, `S07.3 AC7`) therefore passed on their first run; to show they can fail, they were run once with the busy text changed, and both failed (the text was restored).
- Added a component test for AC7 as well (after the busy `alert`, the header's "LabSafe" link, a search and a result's link open the safety page), besides the e2e spec.
- `apps/web/CLAUDE.md`: the `/assistant` row lists S07.3 and names 429 `ASSISTANT_BUSY` among the failures that show the busy `alert`.
- The e2e spec asks one question per project (`[[fake:provider-error]]`), then searches the seeded "Hot plate stirrer Rhine" and opens it (photo loaded, no `alert`, no sideways scroll on either screen).
