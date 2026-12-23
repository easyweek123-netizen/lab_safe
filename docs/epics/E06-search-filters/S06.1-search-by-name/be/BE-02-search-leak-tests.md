---
id: BE-02
story: S06.1
layer: be
status: done # todo | doing | done
depends_on: [BE-01]
covers: [AC7, AC8, AC9, AC10]
updated: 2026-12-11
---

# BE-02 Search never leaks unapproved or deleted content

**Goal:** integration tests prove, through the server, that search text finds only the live version of published pages, for every caller (the E06 part of M3). **Contract:** [story.md](../story.md#api-contract)

## Files

- create `apps/api/test/search-leaks.int.test.ts`
- change `apps/api/test/page-helpers.ts` only if a shared step is missing (for example suggest-an-update or reject through the routes), following `publishPage`

## Constraints

- Build every case through the real routes (submit, approve, reject, `POST /instruments/:slug/updates`, `POST /instruments/:slug/deletion-request`, `DELETE /admin/instruments/:slug`), as `pending-update.int.test.ts` and `delete-page.int.test.ts` do; no direct inserts of revisions.
- Each case searches as an anonymous visitor, a pending account, a rejected account, the page's contributor author and an approved admin, and asserts the five bodies are identical (AC7).
- AC7: the pending update changes name, manufacturer, hazard level and photo; the new name and manufacturer find nothing; "rotary" shows the live name, live `photoId` and live `hazardLevel`; repeat after the admin rejects it.
- AC8: a pending and a rejected new page are absent by name and from "list all".
- AC9: after approval, the new name finds the page with the new `photoId` and level; the old-only name and manufacturer don't.
- AC10: a page with a pending deletion request gives a row equal to the one before the request; a deleted page is absent by name and from "list all".
- If a case fails, the fix belongs in `PublishedInstrumentsQuery.search` (BE-01), noted here.
- Tests titled `S06.1 AC<n>`.
- Schema change: no.

## Out of scope

The filter cases (S06.2 BE-02); the browser (FE-02).

## Implementation notes

**Files changed:**

apps/api/test/search-leaks.int.test.ts

**Differences from the ticket:**

- `page-helpers.ts` unchanged: the update, reject, deletion-request and delete steps are small local helpers in the test file, as in `pending-update.int.test.ts` and `delete-page.int.test.ts`.
- The tests passed on their first run: BE-01's `PublishedInstrumentsQuery.search` already reads only the published revision, so no fix was needed there.
- A second published page ("Fume hood") is in every case, so the list of all and "rotary" prove that only the right row is shown.
- The pending update keeps the model "R-300"; AC9 checks the old-only name ("rotary") and manufacturer ("büchi"), as the criterion says.
