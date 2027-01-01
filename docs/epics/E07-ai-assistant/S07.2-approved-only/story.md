---
id: S07.2
epic: E07
title: Answers only from approved pages
type: feature
status: done # draft | building | in-review | qa | done
covers: [US5]
points: 3
updated: 2026-12-24
---

# S07.2 Answers only from approved pages

| **Status** | see `status:` above |
| --- | --- |
| **Story points** | see `points:` above |
| **Epic criteria** | C5, C6, C7, C8 |
| **Design** | [design.md](../design.md) |
| **UX/UI designs** | none |
| **Dependencies** | S07.1 (the endpoint, the tools and the screen) |

## User story

As the lab's safety officer, I want the assistant to use only what an admin has approved, also while a page is being updated or after it is deleted, so that no student ever acts on an instruction nobody has checked (R1, US13).

## Acceptance criteria

- **AC1** Given a live page and its author's pending update that changes its name, a protective equipment item and its Do NOT text to words found on no other page, When an anonymous visitor, a pending and a rejected account, the author and an admin each ask questions using those words, Then no reply contains them, any link goes to the live page with its live name, and the five bodies are identical.
  - "Nothing the assistant searches or reads contains them": `search_safety_pages` with each word returns nothing new, `get_safety_page` of the live slug has the live values only, and no message given to the model during these questions (recorded with a spy on `LlmProvider.complete`) contains any of the words.
- **AC2** Given the update of AC1 is rejected with a note, When the same questions are asked, Then AC1 holds again, and the note's text is in nothing the model is given.
- **AC3** Given the pending update of AC1, When an anonymous visitor and the author ask about the new name in the browser, Then the reply has none of the new words, and a link, if any, reads the live name and opens the live page.
- **AC4** Given a pending new page and a rejected new page with unique words in their name and text, When anyone asks about them by name or by any of their text, Then neither is found, read or linked; `[[fake:cite=<the page's would-be slug>]]` gets no link.
- **AC5** Given the update of AC1 is approved, When anyone asks using the new name and the new Do NOT words, Then the page is found and read with the new text and linked with the new name; When they ask with words only the old version had, Then those words are in nothing the assistant searches or reads.
- **AC6** Given a published page with a pending deletion request, When anyone asks about it, Then it is found, read and linked, and the search and read results are identical to those before the request.
- **AC7** Given a question that was answered with a link to a published page, When an admin deletes that page and the question is asked again, Then the page is not found, not read and not linked, for anyone; `[[fake:cite=<the deleted slug>]]` gets no link.
- **AC8** Given a published page that the assistant links in the browser, When an admin deletes it and the visitor asks again, Then the reply has no link to it (it is "I don't know", or links only other pages).

## Out of scope

- New behaviour: this story adds tests, and fixes only what they find. The limit (S07.3), the real model (S07.4).
- The search page and the page address (proven in E05 and E06).

## API contract

No change. `POST /api/assistant/ask` and the tools as in [S07.1](../S07.1-ask-assistant/story.md#api-contract).

| Method | Path | Who may call | Request → Response | Errors |
| ------ | ---- | ------------ | ------------------ | ------ |
| POST | /api/assistant/ask | Public (same answer for everyone) | `AskAssistantRequest` → 200 `AssistantReply` | as S07.1 |

## UI states

| Route | Loading | Empty | Error | Success |
| ----- | ------- | ----- | ----- | ------- |
| `/assistant` | as S07.1 | as S07.1 | as S07.1 | as S07.1; links only ever to live pages |

## Approach

- **API:** `apps/api/test/assistant-leaks.int.test.ts`, following `search-leaks.int.test.ts` (the update, reject, approve, deletion-request and delete routes, the five callers); the spy as in S07.1 BE-03; the tools through `app.get(AssistantTools)`.
- **e2e:** `e2e/tests/assistant-leaks.spec.ts` with `apiContributor`, `suggestUpdate`, `approveThroughApi`, `deletePublishedPage` and a unique token per page (`uniqueSearchToken`), as `search.spec.ts` does.

## Tickets

1. [BE-01 The assistant never uses unapproved or deleted content](be/BE-01-assistant-leak-tests.md)
2. [FE-01 Leak journeys in the browser](fe/FE-01-assistant-leak-journeys.md)

## Known gaps

- F1 [minor][fe]: `apps/web/src/pages/admin-review-submission/ReviewSubmissionPage.test.tsx:263` (an E04 test) reads `getByRole('status')` while "Loading pages to review…" may also be on screen, so `pnpm verify` fails now and then. Fix: wait for the list first, or pick the status by its text.

## Verification

**GREEN** · 2026-12-24 · architect review round 1 APPROVE ([review.md](review.md)); one minor finding, F1, in an E04 test this story does not touch. `pnpm verify` passed (second full run: shared 253, API unit 187, web 629, integration 644, docs-check OK) and `pnpm e2e` gave 133 passed, 1 skipped (both reported by the main session). Every acceptance criterion has a passing test titled `S07.2 AC<n>`: `apps/api/test/assistant-leaks.int.test.ts` (AC1, AC2, AC4–AC7: replies for the five callers, direct `AssistantTools` calls, and a `LlmProvider.complete` spy on every system prompt and tool result) and `e2e/tests/assistant-leaks.spec.ts` at both widths (AC3, AC8). No production code, schema or contract changed.

## Changes
