# Review: S07.1

<!-- architect. blocker: an acceptance criterion broken, a refused role gets in, data lost or leaked, a test weakened.
     major: a named rule, edge case or screen state wrong, or a criterion without a real test.
     minor: anything else; it becomes a known gap. -->

## Round 1 · 2026-12-24 · verdict: APPROVE

`pnpm verify`: ✅ (reported by the main session: exit 0; shared 253, API unit 187, web 629, integration 638, build OK, docs-check OK). `pnpm e2e`: ✅ 129 passed, 1 skipped (the desktop run of the mobile-only `every-screen-375` test).

No blocker or major is open. No findings.

Also checked:

- **AC1–AC13** each have real tests titled `S07.1 AC<n>`: shared `assistant.test.ts` (contract); `safety-page-text.test.ts`, `source-check.test.ts`, `assistant.service.test.ts`, `fake-llm.provider.test.ts` (AC2–AC6, the loop with a scripted provider); `assistant-tools.int.test.ts` (AC4: ranking, the 5 cap, guideline, PPE and hazard words, pending and rejected never found, stop words, bound query syntax, unknown and unpublished slugs, bad arguments); `assistant.int.test.ts` (AC2, AC3, AC5 with `cite=` unread, pending id, deleted, unknown, `no-answer`, `loop` with 4 calls and 3 skipped, AC6, AC7, AC10, AC11); `AssistantPage.test.tsx`, `AppShell.test.tsx` (six screens × five roles), `client.test.ts` (AC1–AC3, AC6–AC9, AC12); `e2e/tests/assistant.spec.ts` at both widths and `every-screen-375.spec.ts` (AC13).
- **E07-D1 / R1:** `searchText` is one bound statement that joins through `published_revision_id` with `status = 'APPROVED'` and takes no caller; `get_safety_page` reuses `findBySlug` and turns its 404 into "No published safety page has this address." with `source: null`. Only `slug, name` go back to the model from search; the read text has no approver, author, photo, revision or instrument id (asserted in both unit and integration tests).
- **Sources:** the "read" set and the conversation are local to one `ask`; `checkSources` keeps read slugs in the model's order, once each, with the read name; an empty answer, invalid `give_answer`, plain text or tools on the forced 4th call → `unknown`. The 4th call offers only `give_answer`, forced; more than 3 calls in a round get the "skipped" result, one tool message per call id.
- **Access:** controller `@Public()`, thin, `ZodValidationPipe(AskAssistantRequest)`, never reads `@CurrentUser()`; identical bodies for the five callers; another origin and `text/plain` → 403 `FORBIDDEN` with the model never called; a refused question never reaches the model.
- **Privacy (AC11):** no table changed; the scan of every `public` table finds neither the token nor the answer (with a control that it does find a stored slug); no `Set-Cookie` for an anonymous or signed-in caller; stdout and stderr captured without the token or the answer; the question travels only in the POST body, and the browser keeps the address `/assistant` with no query and no cookie.
- **UI:** the answer and "You asked" are text nodes with `whitespace-pre-line`, the only links are the sources; one `role="status"` `aria-live="polite"` region present from the start; `aria-disabled` "Ask" with submit and Enter ignored while pending; every failure (500, 429, offline, bad body, 20 s abort) is the one `alert` with the question kept; a 400 `fields: question` shows next to the box. `useMutation` with `networkMode: 'always'`, no retry, no `useState` copy of the reply.
- **`AccountMenu.test.tsx` "S02.1 AC5 shows nothing account-related while "me" has not answered":** not a weakening. The old assertion was "exactly one link in the header" (the wordmark). The new one is the exact list `['LabSafe', 'Ask the assistant']` with `toEqual`, so any account link, or any other extra link, still fails it; the "Log in" and "Log out" checks above it are unchanged. Only the link that AC1 requires was added to the expected list.
- **`AI_PROVIDER=fake` refused in production:** deferring it is right. With `fake` the only allowed value, refusing it now would stop every production start-up. S07.4 AC1 and S07.4 BE-01 already contain the check, the BE-03 notes record the deferral, and the epic is merged only after S07.4.
- The other differences in the tickets' notes (the tools' `{ text, results | source }` shape, the `Safety page: <slug>` header, `give_answer` ending a round at once, the trimmed answer, "You asked" also with "I don't know", the box keeping the question after an answer, the header `nav`) match the code and do not break a criterion. Nothing is built beyond the story: no limit, no `ASSISTANT_BUSY`, no real provider, no schema change.
- Still to do in the browser test (not part of this review): the by-hand Lighthouse check of AC12 in `qa.md`.

Where to look first: `apps/api/src/modules/assistant/assistant.service.ts` (the loop and the source check), `apps/api/src/modules/instruments/published-instruments.query.ts` (`searchText`), `apps/web/src/pages/assistant/AssistantPage.tsx` (states and the live region)
