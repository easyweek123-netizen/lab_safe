---
id: FE-02
story: S07.1
layer: fe
status: done # todo | doing | done
depends_on: [BE-03, FE-01]
covers: [AC1, AC2, AC3, AC11, AC12, AC13]
updated: 2026-12-23
---

# FE-02 The assistant journey in the browser

**Goal:** `pnpm e2e` proves the assistant journey at 1280 px and 375 px on the stand-in model, with no key and no network. **Contract:** [story.md](../story.md#api-contract)

## Files

- create `e2e/tests/assistant.spec.ts`
- create `e2e/helpers/assistant.ts` (open the assistant from the header, ask, the reply region, the source link)
- change `e2e/tests/every-screen-375.spec.ts` (`/assistant` with an answer shown)
- change `apps/web/CLAUDE.md` ("Tests": the assistant helpers)

## Constraints

- AC1 from the header of `/` and of a safety page; AC2 with the seeded "Hot plate stirrer Rhine" and its source link opening the public page; AC3 with words found on no page.
- AC11: a fresh anonymous context has no cookie after opening `/assistant` and asking; the address stays `/assistant`.
- AC12 keyboard only with `tabTo` and `expectFocusVisible` (`e2e/helpers/search.ts`); the reply is in the live region and the focus has not moved.
- `hasNoHorizontalScroll` on `/assistant` with an answer, at both widths.
- Keep the number of questions per run small (the count is site-wide from S07.3, default 100 an hour for the whole run).
- Tests titled `S07.1 AC<n>`.
- Schema change: no.

## Out of scope

Leak journeys (S07.2 FE-01); failure journeys (S07.3 FE-01); Lighthouse (by hand, `qa.md`).

## Implementation notes

**Files changed:**

- e2e/tests/assistant.spec.ts
- e2e/helpers/assistant.ts
- e2e/tests/every-screen-375.spec.ts
- apps/web/CLAUDE.md

**Differences from the ticket:**

- No new component tests: FE-01 already has a component test per covered criterion; this ticket's tests are the four Playwright tests `S07.1 AC1`, `S07.1 AC2` (with AC11), `S07.1 AC3`, `S07.1 AC12`, at both widths, plus the `/assistant` step in `every-screen-375.spec.ts` (title kept as `S06.5 AC7`).
- The Rhine slug comes from the public search API (`publishedSlug`), not from a hard-coded value, so the spec does not depend on how the seed's slug was made.
- AC3's question is "What is the zq<12 random letters>?": every other word is a Postgres English stop word, so the search finds nothing whatever other specs have published.
- AC12 asks with "Ask" reached by Tab and Enter (the button); Enter in the box is covered by FE-01's component test, to keep one question per test. Three questions per project, plus one in `every-screen-375`.
- AC11 in the browser: the context has no cookie after opening `/assistant`, after the answer and after opening the source; the address stays `/assistant` with no query.
