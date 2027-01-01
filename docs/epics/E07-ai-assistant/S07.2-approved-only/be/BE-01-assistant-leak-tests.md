---
id: BE-01
story: S07.2
layer: be
status: done # todo | doing | done
depends_on: []
covers: [AC1, AC2, AC4, AC5, AC6, AC7]
updated: 2026-12-23
---

# BE-01 The assistant never uses unapproved or deleted content

**Goal:** integration tests prove the assistant part of R1, M3 and US13 for every case of epic C5–C8, through the server, for every caller. **Contract:** [story.md](../story.md#api-contract)

## Files

- create `apps/api/test/assistant-leaks.int.test.ts`
- change `apps/api/test/page-helpers.ts` only if a shared step is missing (for example a helper to suggest, reject or approve an update), with no change for existing tests
- change `apps/api/src/modules/assistant/…` or `published-instruments.query.ts` only to fix a leak a test finds (record it in the notes)

## Constraints

- Every unique word (name, PPE note or item, Do NOT text) is checked three ways: the reply bodies, `AssistantTools` search and read results called directly, and every message passed to `LlmProvider.complete` (a `vi.spyOn` that keeps the fake's behaviour).
- Callers for AC1, AC2: anonymous, pending, rejected, the author (contributor) and an admin; bodies compared for equality.
- AC4 pages have no slug: try their name, their text, and a slug made from their name with the shared `slugify`.
- AC6 compares the tool results byte for byte before and after the request; AC7 asks once before and once after `DELETE /api/admin/instruments/:slug`.
- No new production behaviour; if a test fails because of a real leak, fix it in `PublishedInstrumentsQuery` or the tools, never in the test.
- Tests titled `S07.2 AC<n>`.
- Schema change: no.

## Out of scope

Browser journeys (FE-01).

## Implementation notes

**Files changed:**

apps/api/test/assistant-leaks.int.test.ts

**Differences from the ticket:**

- No leak found, so no production code and no `page-helpers.ts` change; the update, reject, approve, deletion-request and delete steps are local helpers in the test, as in `search-leaks.int.test.ts`. The tests passed on the first run because S07.1 already behaves correctly. To prove they can fail, `searchText` was temporarily changed to read every revision (no `published_revision_id` join, no `status = 'APPROVED'`): AC1, AC2, AC4 and AC5 failed. The file was then restored byte for byte.
- "Every message given to the model" is checked as the system prompt plus every tool result: the text the server adds. The user's question and the model's own tool calls are left out, because they contain the words being asked about by design.
- AC5's old-only words are checked with the page's slug blanked out. The slug is set at first publication and keeps the first name's words (`rotary-evaporator-oldvexa`) after a renaming update is approved (E04-D3; the page address is out of scope for this story). Every other place, the reply text included, has none of the old words.
- AC1/AC2 also check that `get_safety_page` of the live slug gives the same text as before the update, and that the PPE label `Face shield` (the update's new item) appears nowhere.
