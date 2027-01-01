---
id: FE-01
story: S07.1
layer: fe
status: done # todo | doing | done
depends_on: [BE-01, BE-03]
covers: [AC1, AC2, AC3, AC6, AC7, AC8, AC9, AC12]
updated: 2026-12-23
---

# FE-01 The assistant screen

**Goal:** `/assistant` lets anyone ask one question and shows the answer with its source links, "I don't know" or "try again later", and every screen has the header link. **Contract:** [story.md](../story.md#api-contract)

## Files

- create `apps/web/src/pages/assistant/AssistantPage.tsx`, `QuestionForm.tsx`, `AssistantReplyView.tsx`, `assistant-messages.ts` and `AssistantPage.test.tsx`
- create `apps/web/src/api/assistant.ts` (`useAskAssistant`)
- change `apps/web/src/api/client.ts` (`apiSend` takes an optional abort signal) and `client.test.ts`
- change `apps/web/src/App.tsx` (route `assistant`, outside every `RequireAccount`)
- change `apps/web/src/components/AppShell.tsx` (header link "Ask the assistant") and add its test
- change `apps/web/src/test/msw.ts` (a default `POST /api/assistant/ask` handler answering the "Hot plate stirrer Rhine" reply)
- change `apps/web/CLAUDE.md` (the `/assistant` row in "Pages")

## Constraints

- The texts word for word from epic open question 3 and AC1, in `assistant-messages.ts`.
- `useAskAssistant`: `useMutation`, `networkMode: 'always'`, no retry, a 20 s abort as backstop; the reply is not copied into `useState`, not put in the address, storage or a cookie. The question shown in "You asked" is the one sent.
- Every failure (any `ApiError`, status 0 included) shows the one `alert`; a 400 shows the server's `fields: question` message next to the box instead.
- One `aria-live="polite"` region rendered from the start holds the loading text and the reply; focus never moves on reply. "Ask" uses `aria-disabled` while loading (it keeps focus, as `PhotoField`'s "Change photo"), and submit does nothing then.
- The answer is a text node with line breaks kept (`whitespace-pre-line`); never `dangerouslySetInnerHTML` or a Markdown renderer. Source links with `<Link>` to `/instruments/<slug>`, named by the source's name.
- Box: `<textarea>` with `maxLength` `QUESTION_MAX`, the privacy line as `aria-describedby`; Enter without Shift submits.
- Phone first and accessible as in `apps/web/CLAUDE.md`; the header wraps at 375 px with no sideways scroll.
- Component tests titled `S07.1 AC<n>` with MSW: each UI state, `[[fake:markup]]`-like text shown verbatim with only the source links, one question at a time, replace on a second question, the alert for 500, 429, offline and a bad body, focus kept.
- Schema change: no.

## Out of scope

The browser journey (FE-02); a question counter or countdown (epic "Out of scope").

## Implementation notes

**Files changed:**

- apps/web/src/pages/assistant/AssistantPage.tsx
- apps/web/src/pages/assistant/QuestionForm.tsx
- apps/web/src/pages/assistant/AssistantReplyView.tsx
- apps/web/src/pages/assistant/assistant-messages.ts
- apps/web/src/pages/assistant/AssistantPage.test.tsx
- apps/web/src/api/assistant.ts
- apps/web/src/api/client.ts
- apps/web/src/api/client.test.ts
- apps/web/src/App.tsx
- apps/web/src/components/AppShell.tsx
- apps/web/src/components/AppShell.test.tsx
- apps/web/src/components/AccountMenu.test.tsx
- apps/web/src/test/msw.ts
- apps/web/CLAUDE.md

**Differences from the ticket:**

- `apiSend` takes the signal as a fifth argument, `options: { signal?: AbortSignal }` (`SendOptions`); an aborted request is a network error (status 0). The 20 s backstop is an `AbortController` with `setTimeout` in `useAskAssistant`, so the component test can drive it with fake timers.
- The live region is one `div` with `role="status"` and `aria-live="polite"`, empty before the first question; the loading text and the reply are inside it.
- "You asked: …" is shown with an answer and with "I don't know"; h2 "Answer" heads both. "Sources" is an h2 (after "Answer"), so the headings stay in order.
- After an answer the box keeps the question (the ticket only requires it after a failure); asking again needs no retyping.
- The header link sits with `AccountMenu` in a new `<nav aria-label="Main">` in `AppShell`, so the header still wraps at 375 px.
- `AccountMenu.test.tsx` "S02.1 AC5 shows nothing account-related while "me" has not answered" counted exactly one header link. It now checks the exact list `["LabSafe", "Ask the assistant"]`: still no account link, as strict as before, with the link AC1 adds.
- A client-side refusal other than empty cannot happen (`maxLength`), so every `AskAssistantRequest` failure shows "Type a question.".
- Extra tests: the trimmed question is sent and shown; a 400 `fields: question` message next to the box with no alert; Shift+Enter adds a line; the 20 s time-out (fake timers); the header link on six screens for all five roles (`AppShell.test.tsx`); `apiSend` with an aborted signal.
