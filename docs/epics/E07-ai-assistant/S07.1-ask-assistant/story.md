---
id: S07.1
epic: E07
title: Ask the assistant
type: feature
status: done # draft | building | in-review | qa | done
covers: [US5]
points: 8
updated: 2026-12-24
---

# S07.1 Ask the assistant

| **Status** | see `status:` above |
| --- | --- |
| **Story points** | see `points:` above |
| **Epic criteria** | C1 (with the stand-in model), C3, C4, C12, C13, C14 (no text stored, no cookie), C16 (journeys at both widths, 375 px every-screen) |
| **Design** | [design.md](../design.md) |
| **UX/UI designs** | none |
| **Dependencies** | none |

## User story

As a student at an instrument, I want to ask a safety question in my own words and get an answer with a link to the safety page it came from, so that I find the one rule I need without reading every page, and can check it on the page itself.

## Acceptance criteria

- **AC1** Given any screen, When an anonymous visitor uses the header link "Ask the assistant", Then `/assistant` opens with h1 "Ask the safety assistant", a box labelled "Your question", the button "Ask", and under the box "Your question is sent to an external AI service. Don't include personal details." as the box's description.
  - The link is in the header on every screen (search, safety page, contributor and admin screens, not found), for every role.
  - No login, no cookie; nothing scrolls sideways at 375 px.
- **AC2** Given the published "Hot plate stirrer Rhine" with heat-resistant gloves, When the visitor asks "Which gloves do I need for the Hot plate stirrer Rhine?", Then the reply shows "You asked: Which gloves do I need for the Hot plate stirrer Rhine?", h2 "Answer" with an answer that names "Heat-resistant gloves", "Sources" with a link "Hot plate stirrer Rhine" to `/instruments/<its slug>`, and "Always check the safety page and ask the responsible person."
  - `POST /api/assistant/ask` answers 200 `{ status: "answered", answer, sources: [{ slug, name }] }`; the name is the live version's.
  - With the stand-in model: it searches the question, reads the first result and quotes the read lines that share a word with the question.
- **AC3** Given no published page covers a question (words found on no page), When it is asked, Then the reply is "I don't know. None of the approved safety pages answers this question." with the note and no link.
  - The API answers 200 `{ status: "unknown" }`.
- **AC4** Given the assistant's two tools, When the model calls `search_safety_pages` and `get_safety_page`, Then the search returns at most 5 `{ slug, name }` of published pages matching any word of the query (name, manufacturer and model ranked first), and the read returns the live version as compact text with every section of the page.
  - The text has name, manufacturer, model, category, lab room, hazard level, training, hazards with notes or "No significant hazards", pictograms, protective equipment with notes or "standard lab attire only", the four guideline sections, emergency phone, each emergency equipment location or "not applicable", the responsible person, all with the PRD's labels.
  - It never has the approver, a contributor, a review note, a version or a photo id.
  - An unknown or unpublished slug reads as "No published safety page has this address." and is not "read"; a query of only stop words finds nothing.
- **AC5** Given the model's final answer, When it cites a slug it did not read in this question, a pending page, a deleted or an unknown slug, Then that source is dropped; When no source is left, or the answer is empty, or the model never calls `give_answer` with valid arguments, Then the reply is `unknown`.
  - A source read and cited twice appears once; the order of the model's list is kept.
  - A model that keeps calling tools gets a 4th call that offers only `give_answer`; at most 3 tool calls run per round, the rest get a "skipped" result.
  - Through the API with `[[fake:cite=<slug>]]`, `[[fake:no-answer]]` and `[[fake:loop]]`.
- **AC6** Given the model writes HTML, a Markdown link or an image in its answer (`[[fake:markup]]`), When the reply is shown, Then those characters appear as typed, the only links on the reply are the "Sources", and line breaks are kept.
  - The server returns the answer unchanged (cut at `ANSWER_MAX`).
- **AC7** Given the box, When "Ask" is used with nothing or only spaces, Then "Type a question." is shown next to the box, the focus is on the box, and nothing is sent; When more than 500 characters are typed or pasted, Then the box holds 500.
  - The server refuses an empty, only-spaces or over-500-character question (counted after trimming), and a missing or non-text `question`, with 400 `VALIDATION_FAILED` (`fields: question`).
- **AC8** Given a question was sent, When the reply is coming, Then "Searching the safety pages…" is shown, "Ask" is `aria-disabled` and a second "Ask" or Enter sends nothing; When the reply arrives, Then it replaces the loading text; When another question is asked, Then its question and reply replace the earlier ones.
- **AC9** Given a question was sent, When the request fails (500, 429, offline, a body outside the contract, or no reply within 20 s), Then the `alert` "The assistant is busy. Try again later." is shown with no answer and no note, the box keeps the question, and asking again works.
- **AC10** Given the same question, When an anonymous visitor, a pending, a rejected, an approved contributor and an admin ask it, Then the five bodies are identical; When the POST comes from another origin or is not JSON, Then it is 403 `FORBIDDEN`.
- **AC11** Given questions were asked, When every table of the database is searched for the question's unique word and the answer's text, Then nothing is found; the response sets no cookie; an anonymous browser has no cookie after opening `/assistant` and asking; the question is never in the address.
  - No log line holds the question or the answer.
- **AC12** Given the keyboard alone, When a student tabs to the box, types, presses "Ask" (or Enter) and tabs to the source link and opens it, Then every step has a visible focus; When the reply arrives, Then a screen reader hears it through the live region while the focus stays where it was.
  - By hand: Lighthouse mobile accessibility on `/assistant` with an answer shown, against `pnpm qa:serve`, at least 90, recorded in `qa.md`.
- **AC13** Given `pnpm e2e` at 1280 px and 375 px, When the assistant journey runs, Then AC1, AC2 (the source link opens the public page), AC3 and AC12 pass in the browser, and `every-screen-375.spec.ts` includes `/assistant` with an answer shown, with no sideways scroll.

## Out of scope

- The hourly limit, `ASSISTANT_BUSY`, the 15 s deadline and the failure triggers (S07.3); the R1 leak cases (S07.2); the real model, its settings and M6 (S07.4).
- Chat history, streaming, rating answers (epic "Out of scope").

## API contract

Shared, in `packages/shared/src/schemas/assistant.ts`, exported from `index.ts`:

- `QUESTION_MAX = 500`, `ANSWER_MAX = 4000`.
- `AskAssistantRequest { question: string }`: trimmed, 1 to `QUESTION_MAX`.
- `AssistantSource { slug: string (min 1), name: string }`.
- `AssistantReply`: discriminated on `status`: `{ status: "answered", answer: string (1 to ANSWER_MAX), sources: AssistantSource[] (min 1) }` or `{ status: "unknown" }`.

| Method | Path | Who may call | Request → Response | Errors |
| ------ | ---- | ------------ | ------------------ | ------ |
| POST | /api/assistant/ask | Public (same answer for everyone) | `AskAssistantRequest` → 200 `AssistantReply` | 400 `VALIDATION_FAILED` (`fields: question`) · 403 `FORBIDDEN` (origin check) · 500 `INTERNAL_ERROR` (S07.3 turns provider failures into 429) |

The model's tools (API only, in `assistant-prompt.ts`): `search_safety_pages { query: string ≤ 200 }`, `get_safety_page { slug }`, `give_answer { status: "answered" | "unknown", answer: string, sources: string[] }`.

## UI states

| Route | Loading | Empty | Error | Success |
| ----- | ----- | ----- | ----- | ------- |
| `/assistant` | `status` "Searching the safety pages…" in the live region; "Ask" `aria-disabled` | form and privacy line only; "Type a question." for an empty box | `alert` "The assistant is busy. Try again later."; question kept | "You asked: …", h2 "Answer", text, "Sources" links, note · or "I don't know. None of the approved safety pages answers this question." + note |

## Approach

- **API:** new module `apps/api/src/modules/assistant/` as in the design's "API layer"; `searchText` is a new method of `PublishedInstrumentsQuery` beside `search` (E07-D1); the read reuses `findBySlug`. Labels from `packages/shared/src/lists.ts`. Follow `instruments.controller.ts` for a thin `@Public()` controller with the Zod pipe. Integration tests use `publishPage`, `createSignedInUser` and `resetTables`; the model is spied with `app.get(LLM_PROVIDER)`.
- **Web:** `src/pages/assistant/` with the route in `App.tsx`; `AppShell` gets the header link; `useAskAssistant` in `src/api/assistant.ts` on `apiSend`; the states as `SafetyPagePage` and the focus rules as `SearchPage`'s status region.
- **e2e:** `e2e/tests/assistant.spec.ts` and `e2e/helpers/assistant.ts`, using the seeded "Hot plate stirrer Rhine" (`e2e/helpers/search-seed.ts`), `tabTo` and `expectFocusVisible` from `e2e/helpers/search.ts`.

## Tickets

1. [BE-01 Contract and the two reading tools](be/BE-01-contract-and-tools.md)
2. [BE-02 The answer loop with the stand-in model](be/BE-02-answer-loop.md)
3. [BE-03 The ask endpoint](be/BE-03-ask-endpoint.md)
4. [FE-01 The assistant screen](fe/FE-01-assistant-screen.md)
5. [FE-02 The assistant journey in the browser](fe/FE-02-assistant-journey.md)

## Known gaps

## Verification

**GREEN** · 2026-12-24 · architect review round 1 APPROVE ([review.md](review.md)), no findings. `pnpm verify` exit 0 and `pnpm e2e` 129 passed, 1 skipped (both reported by the main session). Every AC1–AC13 has a passing test titled `S07.1 AC<n>`: `packages/shared/src/schemas/assistant.test.ts` (contract); `apps/api/test/unit/modules/assistant/` (AC2–AC6: `assistant.service.test.ts`, `source-check.test.ts`, `safety-page-text.test.ts`, `fake-llm.provider.test.ts`); `apps/api/test/assistant-tools.int.test.ts` (AC4); `apps/api/test/assistant.int.test.ts` (AC2, AC3, AC5–AC7, AC10, AC11); `apps/web/src/pages/assistant/AssistantPage.test.tsx`, `apps/web/src/components/AppShell.test.tsx`, `apps/web/src/api/client.test.ts` (AC1–AC3, AC6–AC9, AC12); `e2e/tests/assistant.spec.ts` and `e2e/tests/every-screen-375.spec.ts` (AC1–AC3, AC11–AC13). The by-hand Lighthouse check of AC12 is left to the browser test (`qa.md`).

## Changes
