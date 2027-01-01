---
id: E07
title: AI safety assistant
status: done
covers: [US5, R2]
depends_on: [E04]
branch: epic/E07-ai-assistant
updated: 2027-01-01
---

# E07 AI safety assistant

## Goal

A student asks a safety question and gets an answer taken only from approved safety pages, with a link to each page it came from, or an honest "I don't know". The assistant never tells anyone something an admin hasn't approved, and one shared hourly limit keeps its cost in check.

## Requirements

| Requirement | In this epic | Roles | The user sees |
| ----------- | ------------ | ----- | ------------- |
| US5 Ask the AI assistant | A new assistant screen, opened from the header on every screen (open question 1). One question at a time, no chat history (open question 2). The assistant answers only from the live version of published pages, and links to every page it used. A question the pages don't cover gets "I don't know". | Everyone (anonymous visitor, any account) | A labelled question box with "Ask". After asking: the answer, a link to each page it came from (by the page's name), and "Always check the safety page and ask the responsible person." Or "I don't know. None of the approved safety pages answers this question." with the same note (open questions 3, 4). |
| R2 One shared hourly AI message limit | One count of questions for the whole site, for all visitors and accounts together. Configurable, default 100 per hour. When it is reached, every question gets "try again later" until the next hour starts (open questions 5, 6). Provider failures get the same message. | Everyone | "The assistant is busy. Try again later." and no answer. Search and every other screen keep working. |

This epic also proves what E04, E05 and E06 left to the assistant (PRD acceptance log, E04–E06), and measures M6:

- **R1 and M3:** the assistant never finds, reads, quotes or links a pending page, a rejected page, text that exists only in a pending or rejected update, or a deleted page. R1 is accepted when this epic shows 0 leaks.
- **US13:** after an admin deletes a page, "the assistant no longer uses it".
- **M6:** the 20-question check against seeded data (PRD §5), recorded in `qa.md`.
- **Cross-cutting:** NFR2 (the new screen at 375 px), NFR3 (the new screen is accessible), NFR5 (questions and answers are not stored), NFR6 (English).

## Rules

**What the assistant may use (US5, R1)**

- The assistant uses only **published pages**, each as its **live version**: exactly what an anonymous visitor can read on the page itself. It never sees contributor names or emails, admin notes, earlier versions or anything pending.
- Everyone gets answers from the same pages: an anonymous visitor, a contributor (also the author of a pending update) and an admin.
- Never used, quoted or linked: a pending page, a rejected page, a deleted page, and any name, field value or text that exists only in a pending or rejected update. While an update is pending or rejected, the assistant uses the live version of the page.
- After an update is approved, the assistant uses the new version and no longer anything that only the old version had.
- A page with a pending deletion request is used as before. After the page is deleted, the assistant can no longer find, read or link it (US13).

**What an answer shows (US5)**

- An answer links only to approved pages the assistant actually read for this question. Any other page it names (not read, not published, deleted or unknown) gets no link. If no page remains, the reply is "I don't know".
- Each link shows the page's name and opens its public page.
- The answer is shown as plain text. Nothing the model writes becomes a link, an image or formatting; the only links are the source pages.
- "Always check the safety page and ask the responsible person." is shown with every answer and every "I don't know" (open question 4).
- A question no approved page covers gets "I don't know. None of the approved safety pages answers this question.", with no link.
- Replies are in English (NFR6).

**Asking (US5)**

- One question at a time, with no chat history and no follow-ups. The screen shows the latest question and its reply; asking again replaces them (open question 2).
- A question is at most 500 characters (open question 7). An empty question, or one of only spaces, shows "Type a question." and is not sent.
- While the reply is coming: "Searching the safety pages…", and a second question can't be sent until the reply arrives.
- If no reply arrives within 15 seconds, the student sees "The assistant is busy. Try again later."
- Under the question box: "Your question is sent to an external AI service. Don't include personal details." (open question 8).

**The hourly limit (R2)**

- One count for the whole site. Every question sent to the AI model counts, whatever the reply ("I don't know" and provider failures included). A question refused by the limit, an empty question and a question over 500 characters don't count (open question 6).
- The limit is set in configuration and is 100 per hour when not set.
- Once the count reaches the limit, every further question in that hour gets "The assistant is busy. Try again later." and is not sent to the model. The count starts again at the start of the next clock hour (open question 5).
- When one question is left in the hour and two arrive at the same moment, exactly one is sent to the model; the other gets "try again later".
- A provider failure, a time-out or the provider's own rate limit gives the same "The assistant is busy. Try again later."
- The limit and provider failures never affect search, the safety pages or any other screen.

**Privacy (NFR5)**

- Questions and replies are not stored. Only the count for the hour is kept.
- The assistant screen sets no cookie for an anonymous visitor.

**The M6 check**

- `pnpm eval:assistant` asks the real AI model 20 fixed questions against fixed seeded test data: 15 that one approved page answers and 5 that no approved page answers.
- The 15 answerable questions cover different parts of a page (for example protective equipment, a hazard, training, a Do NOT item, the emergency phone number, the location of emergency equipment) and different pages.
- At least 3 of the 5 unanswerable questions ask about content that exists only in a pending new page, a pending or rejected update of a live page, or a deleted page.
- An answerable question passes when the reply is an answer that links to the expected page. Links to other approved pages are allowed (open question 11). An unanswerable question passes when the reply is "I don't know" with no link.
- Targets (PRD §5): at least 14 of 15 answerable questions pass, 5 of 5 unanswerable questions pass, and 0 replies link to a page that isn't approved.
- One run counts; it is not repeated to get a better score (open question 10). The command prints each question, the reply and its links, and the three scores, and fails if a target is missed. The result is recorded in the epic's `qa.md`.

## Scope

- The assistant screen, opened from a header link on every screen: question box, "Ask", the privacy line, the loading, answer, "I don't know" and "try again later" states, links to the source pages and the "check the page" note.
- Asking on the server, for everyone with no login: the assistant searches and reads only the live versions of published pages, links only to pages it read, and turns anything else into "I don't know".
- The site-wide hourly limit, configurable with a default of 100, and "try again later" for the limit, time-outs and provider failures.
- The AI model chosen in the project design (D11), configured on the developer's machine with the user's own key, which is never in the repository. Every automated test uses a stand-in model and needs no key or network.
- Automated tests, through the server and in the browser, of the R1 cases above: a pending and a rejected new page, a pending, a rejected and an approved update of a live page, a page with a deletion request and a deleted page (the E07 part of M3).
- `pnpm eval:assistant` with its 20 fixed questions and seeded data, and its result in `qa.md` (M6).

## Out of scope

- Chat history, follow-up questions and saved chats (PRD §6).
- Showing how many questions are left in the hour, a countdown, a limit per visitor, and an admin view of assistant use.
- Rating answers, feedback buttons and analytics (PRD §3, kapa.ai research).
- Streaming the answer as it is written.
- Answers in other languages (PRD §6), and answers about chemicals beyond what the pages say (PRD §6).
- A lab-wide emergency banner on the assistant screen (open question 9).
- The production AI key and configuration on the demo link (E08).
- Seeding the development database and replacing the placeholder lab rooms (before the demo, at the latest E08).
- Known gaps from earlier epics (listed in the [brief](../../BRIEF.md)) and the acceptance criteria waiting on the user (S03.1 AC17, S03.3 F1).

## Acceptance criteria

- [x] **C1** An anonymous visitor on a phone opens the assistant from the header link on the search page and on a safety page. They see a labelled question box, "Ask" and the privacy line. They ask a question that a published page answers: the reply shows the answer, a link with the page's name that opens its public page, and "Always check the safety page and ask the responsible person." The same works at desktop width, and the screen has no sideways scrolling at 375 px.
- [x] **C2** On the developer's machine with the user's AI key, on `pnpm qa:serve`, asking "Which gloves do I need for the Hot plate stirrer Rhine?" answers heat-resistant gloves, links to "Hot plate stirrer Rhine" and shows the note.
- [x] **C3** A question that no published page covers gets "I don't know. None of the approved safety pages answers this question.", the note, and no link.
- [x] **C4** Automated tests through the server show that a reply links only to published pages the assistant read for that question. A page the model names without reading it, a pending page, a deleted page or an unknown page gets no link; when no link remains, the reply is "I don't know". A reply in which the model writes a link or markup is shown as plain text.
- [x] **C5** The author of a live page submits an update that changes its name, a protective equipment item and its Do NOT text, using words found on no other page. While the update is pending, and again after it is rejected, questions using those words never get them back in a reply, nothing the assistant searches or reads contains them, and any link goes to the live page. This is the same for an anonymous visitor, the author and an admin. Automated tests check it through the server, and a browser test checks the pending case (M3).
- [x] **C6** Automated tests through the server show that a pending new page and a rejected new page are never found, read or linked by the assistant, by their name or by any of their text (M3).
- [x] **C7** The update from C5 is approved. The assistant now finds the page by its new name and reads the new text, and text that only the old version had is no longer in anything it reads.
- [x] **C8** A page with a pending deletion request is found, read and linked unchanged. After an admin deletes a page, the assistant can no longer find, read or link it, for anyone, and a question that was answered from it no longer links to it. Automated tests check it through the server and in the browser (M3, US13).
- [x] **C9** With the limit set to 2, two questions are answered and the third in the same hour, asked from a second browser, gets "The assistant is busy. Try again later." with no answer. An automated test shows the count starts again at the next clock hour, that the limit is 100 when not set, and that a refused, empty or over-long question doesn't count.
- [x] **C10** An automated test sends two questions at the same moment when one is left in the hour: exactly one is sent to the model and answered, and the other gets "try again later".
- [x] **C11** When the AI provider fails, takes longer than 15 seconds or answers with its own rate limit, the student sees "The assistant is busy. Try again later.", and search and the safety pages keep working.
- [x] **C12** While a reply is coming, "Searching the safety pages…" is shown and a second question can't be sent. Asking with an empty box or only spaces shows "Type a question." and sends nothing. A question over 500 characters can't be sent, and the server refuses one.
- [x] **C13** With the keyboard alone, with visible focus, a student types a question, asks it and opens a source link. A screen reader hears the reply when it arrives, without focus moving. Lighthouse accessibility on mobile, against `pnpm qa:serve`, scores at least 90 on the assistant screen with an answer shown, recorded in `qa.md`.
- [x] **C14** An automated test shows that after questions are asked, no question or reply text is stored, only the hour's count, and that an anonymous visitor gets no cookie from the assistant screen (NFR5).
- [ ] **C15** With the user's AI key, `pnpm eval:assistant` asks the 20 fixed questions (15 answerable, 5 not, at least 3 of the 5 about unapproved or deleted content). It prints each question, reply and links and the three scores, and meets the M6 targets: at least 14 of 15 link to the expected page, 5 of 5 answer "I don't know" with no link, and 0 replies link to a page that isn't approved. The run is recorded in `qa.md` (M6).
- [x] **C16** `pnpm verify` and `pnpm e2e` pass with no AI key and no network access to the AI provider. `pnpm e2e` runs the assistant journeys at both widths, and the 375 px every-screen test includes the assistant screen.

## Requirement changes

None. Every rule above is a reading of US5, R1, R2, US13 and M6 as they stand:

- "Try again later" also for provider failures and time-outs extends R2's message to a case R2 doesn't name; it changes nothing R2 requires.
- "Until the hour resets" is read as the start of the next clock hour (open question 5).
- The M6 check includes questions about unapproved and deleted content among its 5 unanswerable questions, so that "0 answers citing an unapproved page" is actually tested. This fits PRD §5 as written.

## Stories

<!-- architect: one row per story. /build-epic updates the status. -->

| ID  | Story | Delivers | Covers | Status |
| --- | ----- | -------- | ------ | ------ |
| S07.1 | [Ask the assistant](S07.1-ask-assistant/story.md) | C1, C3, C4, C12, C13, C14 (no text, no cookie), C16 (journeys, 375 px) | US5 | done |
| S07.2 | [Answers only from approved pages](S07.2-approved-only/story.md) | C5, C6, C7, C8 | US5 | done |
| S07.3 | [Try again later](S07.3-try-again-later/story.md) | C9, C10, C11, C14 (only the count) | R2, US5 | done |
| S07.4 | [The real model, measured](S07.4-real-model-m6/story.md) | C2, C15, C16 (no key, no network) | US5 | done |

## Build report

<!-- /build-epic rewrites this section on every run. -->

Run of 2026-12-24 to 2026-12-29. All four stories are `done`. Nothing is committed.

### 1. Stories

| Story | Tickets | Review | QA | Known gaps |
| --- | --- | --- | --- | --- |
| S07.1 Ask the assistant | BE-01, BE-02, BE-03, FE-01, FE-02 | round 1 APPROVE, no findings | PASS (Lighthouse accessibility 100 / 100) | none |
| S07.2 Answers only from approved pages | BE-01, FE-01 | round 1 APPROVE | PASS | F1 [minor][fe] flaky E04 test `ReviewSubmissionPage.test.tsx:263` |
| S07.3 Try again later | BE-01, BE-02, FE-01 | round 1 APPROVE | PASS (AC1 also by hand, `AI_HOURLY_LIMIT=2`, two browsers) | F1 [minor][be] `apps/api/CLAUDE.md` misses the hourly count and busy errors |
| S07.4 The real model, measured | BE-01, BE-02, BE-03 | round 1 APPROVE | round 1 FAIL (B1, fixed); round 2 FAIL only on B2, kept by the user | B2 [major] counted eval missed M6; F1, F2 [minor]; Groq free-key limit |

### 2. Epic acceptance criteria

| C | Delivered | By |
| --- | --- | --- |
| C1 | yes | S07.1 |
| C2 | yes, by hand on `pnpm qa:serve:ai` with the real model (qa round 2) | S07.4 |
| C3 | yes | S07.1 |
| C4 | yes | S07.1 |
| C5 | yes | S07.2 |
| C6 | yes (M3: 0 leaks) | S07.2 |
| C7 | yes | S07.2 |
| C8 | yes | S07.2 |
| C9 | yes | S07.3 |
| C10 | yes | S07.3 |
| C11 | yes | S07.3 |
| C12 | yes | S07.1 |
| C13 | yes | S07.1 |
| C14 | yes | S07.1 (no text, no cookie), S07.3 (only the count) |
| C15 | **partly**: `pnpm eval:assistant` exists and ran once, printing each question, reply and the scores; the run missed M6 (unanswerable 2/5) because Groq's daily limit ran out on questions 18–20. Not rerun, by the user's decision of 2026-12-29 | S07.4 |
| C16 | yes | S07.1, S07.4 |

### 3. Findings and bugs

- S07.2 F1 [minor][fe]: known gap.
- S07.3 F1 [minor][be]: known gap; the architect updates `apps/api/CLAUDE.md` at `/complete-epic`.
- S07.4 F1 [minor][be] (eval start-up message): known gap.
- S07.4 F2 [minor][docs] (AI settings and the two real-model commands missing from `apps/api/CLAUDE.md`, root `CLAUDE.md`, design doc §9): known gap, for `/complete-epic`.
- S07.4 B1 [blocker][be] Groq answered HTTP 400 to every question: **fixed**. The model sometimes replied with text instead of calling `give_answer`; Groq refuses that with `tool_use_failed` or `output_parse_failed`. These now raise `LlmUnavailableError('no-tool-call')` and the loop goes straight to the forced `give_answer` call; the prompt says every reply is a tool call; the provider logs Groq's error type, code and message (never the key, request or question).
- S07.4 B2 [major][be] counted eval missed M6 (15/15, **2/5**, 0): **known gap by the user's decision** ("I think we can ignore this eval"). Not a wrong answer: the 3 missing questions never reached the model.

### 4. Migrations

- `apps/api/src/db/migrations/1798075035491-CreateAssistantUsage.ts` (S07.3 BE-01): table `assistant_usage` (`hour_bucket` primary key, `message_count` ≥ 1, timestamps); `down` drops the table. Approved by the user and run on the development database on 2026-12-26.

### 5. Differences from the design

- **New loop rule (S07.4 BE-01, from B1):** when the provider refuses round 1, 2 or 3 because the model did not call a tool, the service brings E07-D2's forced `give_answer` call forward. Still at most 4 calls. For the architect to record at `/complete-epic`.
- S07.2 BE-01: no leak found, so no production code changed; the old-only words of AC5 are checked with the slug blanked out, since a renamed page keeps its first address (E04-D3).
- S07.2 FE-01: each test page's unique token is a word of letters, because the assistant's search matches any word.
- S07.3 FE-01: no page code changed; the existing busy alert already covered 429 `ASSISTANT_BUSY`.
- S07.4 BE-03: each eval question holds its expected page's name, resolved to the slug before the run.
- Earlier design-doc departures, already in `design.md`: E07-D2 (`give_answer` tool instead of structured output, design-doc D12) and E07-D3 (full-text search per question, no `search_vector` column).
- Environment: `node_modules` was relinked with `pnpm install --offline --frozen-lockfile --force` because iCloud had offloaded about 9,400 files; no version changed.

### 6. Where to look first

- `apps/api/src/modules/assistant/assistant.service.ts`: the answer loop, the forced `give_answer` call and the new `no-tool-call` fallback.
- `apps/api/src/modules/assistant/llm/openai-compatible.provider.ts`: the Groq request, error mapping and error logging.
- `apps/api/src/modules/assistant/assistant-tools.ts` and `apps/api/src/modules/instruments/published-instruments.query.ts` (`searchText`): the only way the model reads pages (E07-D1).
- `apps/api/src/modules/assistant/source-check.ts`: links only to pages read for that question.
- `apps/api/src/modules/assistant/assistant-usage.service.ts`: the atomic hourly count.
- `apps/api/src/modules/assistant/assistant-prompt.ts`: the prompt rules changed for B1.

### 7. Final checks (Step 3)

- `pnpm verify` 2026-12-29: exit 0. Shared 254, API unit 280, web 631, integration 665; build passes; docs-check OK (209 docs, 8 epics).
- `pnpm e2e` 2026-12-29: exit 0, 177 passed, 1 skipped (7.4 min).
- `node .claude/tools/docs-check.mjs`: OK.

### 8. How to try it

On `pnpm qa:serve` (`http://localhost:4100`, fake AI; no key needed):

**Anonymous student**
1. Open the search page, then "Assistant" in the header.
2. Ask "Which gloves do I need for the Hot plate stirrer Rhine?": an answer, a link to the page and the "check the page" note.
3. Open the source link with the keyboard (Tab, Enter): the published page opens.
4. Ask "What is the boiling point of mercury?": "I don't know…", no link.
5. Press "Ask" with an empty box: "Type a question."
6. Narrow the window to 375 px: no sideways scroll.

**Contributor and admin**
1. As a contributor, submit an update to a live page with a new word in its name; ask the assistant about that word: "I don't know".
2. As admin, approve it; ask again: the page is found by its new name.
3. As admin, delete a page; ask about it: no link to it.

**Real model (optional, uses your Groq key's 100 requests a day):** `pnpm qa:serve:ai`, then step 2 of the student list.

## Verification

<!-- architect, /complete-epic: **GREEN** or **RED** · date, then the evidence. -->

**GREEN** · 2027-01-01, with M6 not measured in full, as the user accepted (below).

- **Defect found and fixed the same day:** `.env.example:19` held a value in the form of a Groq key for `AI_API_KEY`, added on 2026-12-28 and never committed. This broke S07.4 AC1 ("`AI_API_KEY` (empty)") and the Scope rule that the key is never in the repository. The main session blanked it. Re-checked: the line is exactly `AI_API_KEY=`, and `git grep --untracked` finds no Groq-form key in any file. Revoking the old key at Groq is the user's step.
- **C15 and M6, not met, kept by the user:** the one counted `pnpm eval:assistant` (S07.4 qa round 2, 2026-12-28) scored answerable 15/15, unanswerable **2/5** and 0 links to pages that aren't approved. Questions 18–20 never reached the model: the free key's limit of 100 requests a day ran out. All 17 questions that did reach the model passed. Open question 10 says a missed target makes the epic RED. The user decided on 2026-12-29 to keep S07.4 B2 as a known gap ("I think we can ignore this eval"). I don't count it as a code defect: the command, its scoring and the loop work as designed. But M6 is **not measured in full**. The product-manager's acceptance log must say so and carry M6 to E08's release checks, or the user must allow one more counted run on a fresh daily limit (about 60–80 requests, with no other real questions that day).
- **Stories:** S07.1–S07.4 are all `done`. Each got architect APPROVE in round 1, verification GREEN ([S07.1](S07.1-ask-assistant/review.md), [S07.2](S07.2-approved-only/review.md), [S07.3](S07.3-try-again-later/review.md), [S07.4](S07.4-real-model-m6/review.md)) and a browser test PASS, except S07.4 (qa round 2 FAIL only on B2, see above). There were no feedback rounds (no `epic-review.md`).
- **Criteria:** C1, C3–C14 and C16 are delivered as the Build report's table maps them, each with tests titled `S07.<n> AC<m>`. C2 was checked by hand on `pnpm qa:serve:ai` with the real model (S07.4 qa round 2: "Heat-resistant gloves", the link, the note, at both widths). C13's Lighthouse mobile accessibility score is 100 ([S07.1 qa.md](S07.1-ask-assistant/qa.md)). C6 and M3: 0 leaks. C15 is only partly delivered (above).
- **Checks** (main session, 2026-12-29, confirmed today by Step 1): `pnpm verify` exit 0 (shared 254, API unit 280, web 631, integration 665, docs-check OK). `pnpm e2e` 177 passed, 1 skipped (the desktop run of the mobile-only every-screen test). No automated test needs a key or the network (C16).
- **Code against design:** I read `assistant.service.ts`, `llm/openai-compatible.provider.ts`, `llm/llm-provider.ts`, `config.ts`, `published-instruments.query.ts` (`searchText`) and the two test configs.
  - The route is `@Public()`, passes the origin check and reads no caller. The tools read only through `PublishedInstrumentsQuery` (E07-D1).
  - The search is a bound `plainto_tsquery`, turned into OR, over a document built per query, with no column or index (E07-D3).
  - The count is reserved with one atomic upsert before the model is called (I10, E07-D5), and one `AI_TIMEOUT_MS` deadline covers every call. Every `LlmUnavailableError` becomes 429 `ASSISTANT_BUSY`.
  - There are rounds 1–3, a forced `give_answer` 4th call (E07-D2), and the `no-tool-call` path into it. It still makes at most 4 calls, and unit tests cover it (`assistant.service.test.ts`, `openai-compatible.provider.test.ts`).
  - Sources are only pages read for the question. The provider uses `fetch` with no SDK (E07-D4). Its error log line holds only type, code and message, at most 300 characters, with the key masked.
  - `fake` is refused in production. The integration config and `TEST_ENV` force `fake`.
  - There is one migration, `CreateAssistantUsage`, and it matches the entity (S07.3 review). No new dependency.
- **Documents brought up to date:**
  - [design doc](../../technical-design/design-doc.md): §1, §2, §3 (the `assistant_usage` columns, no `search_vector`, I10 as built), §4, §6.3, §7 (three tools, the loop rule, the request, failure kinds, logging, the fake), §8, §9 (`pnpm qa:serve:ai`, `pnpm eval:assistant`, the assistant seed), §10 (every `AI_` setting), §11 (Groq limits), D9 (E07-D3), D12 (E07-D2).
  - [design.md](design.md): the B1 loop rule, the provider log line, what `searchText` leaves out, the settings as built, the Groq limits seen.
  - `apps/api/CLAUDE.md`: the `assistant` module with the count, deadline and failure kinds (S07.3 F1), the `assistant_usage` entity exception, the E07-D3 query exception, the AI configuration and key rules (S07.4 F2), and assistant logging.
  - Root `CLAUDE.md` commands table: `pnpm qa:serve:ai` and `pnpm eval:assistant` (S07.4 F2).
  - `apps/web/CLAUDE.md`: the page list already has `/assistant` and matches `App.tsx`, so no change.
- **Known gaps left open:**
  - S07.2 F1, the flaky E04 test `ReviewSubmissionPage.test.tsx:263`.
  - S07.4 F1, the eval's "did not answer within 30 s" message when the copy exits at start-up.
  - S07.4 B2 (M6, above).
  - The Groq free key's limit of about 25–33 questions a day, for the E08 demo.
  - S07.3 F1 and S07.4 F2 are closed by the document updates above.
- **For the user, wording of frozen criteria** (not changed here):
  - S07.2 AC1's sub-bullet should say "every system prompt and tool result given to the model" (that is what is tested).
  - S07.2 AC5 should note that the page's address keeps its first name (E04-D3).
  - S07.4 AC7 should say an answerable question also fails when it links a page that isn't published.

## Open questions

Each has the simple option chosen until the user answers.

1. **Where does the assistant live?** *Chosen:* its own screen, opened from an "Ask the assistant" link in the header on every screen. This keeps the search page's first screen at 375 px as E06 accepted it (search box and first result visible).
2. **One question or a conversation?** *Chosen:* one question at a time; the screen shows only the latest question and reply, and asking again replaces them. No follow-ups (PRD §6, design D12).
3. **The exact texts.** *Chosen:* "I don't know. None of the approved safety pages answers this question." · "The assistant is busy. Try again later." · "Always check the safety page and ask the responsible person." (from US5, word for word).
4. **Is the "check the page" note shown with "I don't know" too?** *Chosen:* yes, with every answer and every "I don't know"; not with "try again later", which is not an answer.
5. **When does "the hour" reset?** *Chosen:* at the start of each clock hour (13:00, 14:00 …), not a rolling 60 minutes.
6. **Which questions count towards the limit?** *Chosen:* every question sent to the model, whatever the reply. Questions refused by the limit, empty ones and over-long ones don't count.
7. **How long can a question be?** *Chosen:* 500 characters.
8. **Privacy line.** *Chosen:* show "Your question is sent to an external AI service. Don't include personal details." under the box, and store no question or reply. A student could type personal details, and the question leaves our server.
9. **An emergency banner on the assistant screen?** *Chosen:* no. The PRD has no lab-wide emergency number; a page's own number appears when the answer comes from its Emergency section, and the "check the page" note points to the page.
10. **How is M6 run, and by whom?** *Chosen:* the user puts their own free Groq key in `.env` (never committed; agents never read it). The qa-engineer runs `pnpm eval:assistant`, which loads the key itself, once, and records that run in `qa.md`; a missed target makes the epic RED, with no re-runs for a better score. If no key is set, the command says so, and the user runs it and pastes the result. **Without a key, C2 and C15 can't be checked and the epic can't be accepted.**
11. **What counts as "citing the right page" in M6?** *Chosen:* the expected page is among the reply's links; links to other approved pages are allowed. "I don't know" counts as declined only with no link.
12. **Which data does M6 use?** *Chosen:* the 50 published test pages E06 seeds for `pnpm e2e` and `pnpm qa:serve`, plus a pending new page, a rejected new page, a pending and a rejected update of a live page, and a deleted page, all on the test database only. The development database is not seeded.

## Changes

- 2026-12-23 · Product-manager `/design-epic E07`: goal, requirements, rules, scope, out of scope, acceptance criteria C1–C16 and open questions 1–12 written, replacing the planning-time exit criteria and scope. Adds the obligations from E04–E06 (R1 and M3 against pending, rejected and approved updates, pending and rejected new pages, a deletion request and a deleted page; US13 "the assistant no longer uses it") and the M6 check. The old exit criterion's "rotary evaporator" question became C2 with a seeded page ("Hot plate stirrer Rhine"), because the test seed has no rotary evaporator. No requirement change.
- 2026-12-23 · Architect `/design-epic E07`: [design.md](design.md) written (E07-D1 to E07-D6, design open questions A–F) and the story table filled with S07.1–S07.4 and their tickets. One migration, `CreateAssistantUsage` (S07.3 BE-01), which needs the user's approval; no `search_vector` column (E07-D3); no new dependency. No acceptance criterion changed.
- 2027-01-01 · Architect `/complete-epic E07`: Verification written, first RED for the key-like value in `.env.example`; C15 and M6 not met, kept by the user's decision of 2026-12-29. The deviations are recorded in the design doc (E07-D2, E07-D3, the B1 loop rule, the commands, the settings), [design.md](design.md), `apps/api/CLAUDE.md` and the root `CLAUDE.md` commands table. No acceptance criterion or status changed.
- 2027-01-01 · Architect `/complete-epic E07`, re-check: `.env.example`'s `AI_API_KEY` is empty again (blanked by the main session) and no file holds a Groq-form key, so Verification is now GREEN, with M6 not measured in full, as the user accepted.
- 2027-01-01 · Product-manager `/complete-epic E07`: C1–C14 and C16 ticked against the stories' tests (`S07.<n> AC<m>`), qa.md run 1 of S07.1–S07.3, S07.4 qa.md run 2 (C2 by hand with the real model at both widths), the Lighthouse score in S07.1 qa.md and the Step 1 checks of 2027-01-01. **C15 is not ticked:** the one counted eval scored 15/15, 2/5 and 0, because questions 18–20 never reached the model. The user decided on 2026-12-29 not to rerun it ("I think we can ignore this eval"). That decision overrides open question 10's "a missed target makes the epic RED", so the epic is accepted GREEN with C15 waived and M6 carried to the release checks (E08). Acceptance-log entry E07 (GREEN) added to the [PRD](../../prd/PRD.md#8-acceptance-log). No requirement change. The criterion texts are unchanged; the three wording items in Verification are waiting for the user.
