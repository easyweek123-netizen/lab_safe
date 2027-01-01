---
id: FE-01
story: S07.2
layer: fe
status: done # todo | doing | done
depends_on: [BE-01]
covers: [AC3, AC8]
updated: 2026-12-23
---

# FE-01 Leak journeys in the browser

**Goal:** `pnpm e2e` shows at both widths that a pending update's words never come back from the assistant and that a deleted page is no longer linked. **Contract:** [story.md](../story.md#api-contract)

## Files

- create `e2e/tests/assistant-leaks.spec.ts`
- change `e2e/helpers/assistant.ts` only to share a step both specs need

## Constraints

- Set up through the API (`apiContributor`, `suggestUpdate`, `approveThroughApi`, `deletePublishedPage`); only the questions go through the browser.
- Every page gets a unique token in its name and the questions use it, because other specs and the seed share the database.
- AC3 as an anonymous visitor and as the logged-in author; AC8 asks once before and once after the delete in the same browser.
- Assert what the student sees: the reply text and every link's name and address.
- At most four questions per test (the site-wide count, S07.3).
- Tests titled `S07.2 AC<n>`.
- Schema change: no.

## Out of scope

The server-side cases (BE-01).

## Implementation notes

**Files changed:**

e2e/tests/assistant-leaks.spec.ts
e2e/helpers/review.ts

**Differences from the ticket:**

- `e2e/helpers/review.ts` gets an optional `doNot` in `ApiPageOptions` (default unchanged), so the update of AC1 can change its Do NOT text through `suggestUpdate`; `e2e/helpers/assistant.ts` is unchanged.
- The unique token of each page is a word of letters (`zq` + 10 letters), not `uniqueSearchToken`: the assistant's search matches any word (OR), and the hyphenated token would split into words such as `desktop` that other specs' pages share, so the stand-in model could read another page first.
- AC3 asks two questions per visitor: the new name's word alone ("I don't know", no link), then the live word with the new name and Do NOT words (only the live page, linked with its live name; clicking it opens the live page). "None of the new words" is checked on the reply without its "You asked: …" echo, which repeats the question by design. The new PPE label "Face shield" and "Vacuum concentrator" (the new name's other words) are checked too; they are not asked, because they are on other pages.
- AC8 also asks a third time with `[[fake:cite=<the deleted slug>]]`: no link. Each question waits for its own `POST /api/assistant/ask` response, so asking the same question twice never reads the previous reply.
- The tests passed on the first run (S07.1 already behaves). To prove they can fail, the spec was temporarily changed to approve the update before asking (AC3) and to skip the delete (AC8): all four failed in both projects; the spec was then restored byte for byte.
