---
id: S06.3
epic: E06
title: Delete a page from the search results
type: feature
status: done # draft | building | in-review | qa | done
covers: [US1, NFR3]
points: 3
updated: 2026-12-14
---

# S06.3 Delete a page from the search results

| **Status** | see `status:` above |
| --- | --- |
| **Story points** | see `points:` above |
| **Epic criteria** | C9 (browser), C10, C13 (an admin deletes with the keyboard), C16, C18 (delete-from-search journey), C19 |
| **Design** | [design.md](../design.md) |
| **UX/UI designs** | none |
| **Dependencies** | S06.1 (result rows), S06.2 (the filter check of AC7) |

## User story

As an admin, I want to delete a page straight from its row in the search results, so that I can remove outdated instruments from the full list of published pages without opening each one.

## Acceptance criteria

- **AC1** Given search results, When an approved admin views them, Then each row has "Delete page"; When an anonymous visitor, a pending account, a rejected account or an approved contributor (also the page's author) views them, Then no row has "Delete page".
  - Decided from `GET /api/auth/me`; while it loads or if it fails, there is none and the rows are unchanged.
  - The server keeps refusing everyone but an approved admin (S05.3 AC6, unchanged).
- **AC2** Given a row's "Delete page", When the admin presses it, Then the S05.3 confirmation opens in the row with the heading "Delete <name>?" (an h3) and the focus on it; When they press "Cancel" or Escape, Then it closes, nothing is sent and the focus returns to the row's "Delete page".
- **AC3** Given the confirmation, When the admin confirms, Then "Deleting…" shows with both buttons disabled; on success the page-level `status` "<name> was deleted." appears with the focus on it, the row leaves the results, the count drops by one, and the search text and filters are kept.
- **AC4** Given the page was already deleted (by another admin), When the admin confirms, Then the page-level `status` "<name> was not found. It may have been deleted already." appears with the focus on it, and the row leaves the results.
- **AC5** Given the confirmation, When deleting fails otherwise, Then it stays open with the S05.3 AC7 `alert` and the row stays: offline "Couldn't reach LabSafe. Check your connection and try again."; 401 "Your session has ended. Log in again in another tab, then try again here."; 403 "Only admins can delete pages."; anything else "Something went wrong on our side. Try again."
- **AC6** Given an open delete confirmation (in a search row, on the public page, in "My submissions" or on a deletion request) or an open request-deletion confirmation, When the focus is moved out of it (for example to the header link) and Escape is pressed, Then it closes exactly as with "Cancel": nothing is sent, nothing is deleted or requested, and the focus returns to the button that opened it (S05.3 B2).
  - While "Deleting…" or "Sending…" runs, Escape does nothing, as before.
- **AC7** Given a 375 px and a 1280 px wide window, When `pnpm e2e` runs, Then the delete-from-search journey passes at both widths, with the keyboard alone and visible focus: the setup admin searches a unique published page, opens "Delete page" in its row, presses Escape with the focus moved out (closed, page still found), opens it again and confirms; "<name> was deleted." shows and the row is gone; then, for an anonymous visitor, the page is found neither by its name, nor by its category with its name, nor in the list of every page; an anonymous visitor and an approved contributor see no "Delete page" in any row; nothing scrolls sideways with the confirmation open.

## Out of scope

- A new delete endpoint or change to its rules (S05.3); deleting several pages at once.
- Other confirmations or dialogs.

## API contract

No change. The search page uses S06.1's `GET /api/instruments` and S05.3's endpoint:

| Method | Path | Who may call | Request → Response | Errors |
| ------ | ---- | ------------ | ------------------ | ------ |
| DELETE | /api/admin/instruments/:slug | Admin | `InstrumentSlugParam` → 200 `DeletedInstrument` | 400, 401, 403, 404 |

## UI states

| Route | Loading | Empty | Error | Success |
| ----- | ------- | ----- | ----- | ------- |
| `/` (admin) | no "Delete page" until `me` answers; "Deleting…", buttons disabled | after the last row leaves: the S06.1 empty text | the AC5 `alert` in the confirmation; a 404: page-level "<name> was not found. It may have been deleted already." | page-level "<name> was deleted.", row gone |

## Approach

- `SearchResultRow` shows `DeletePageConfirmation` (`headingLevel` 3) for an approved admin (pattern `SafetyPagePage`); `SearchPage` holds the outcome message in local state and focuses it (pattern `RequestDeletionConfirmation`'s focused `status`).
- `DeletePageConfirmation` gains an optional `onNotFound`, called on a 404 instead of the in-place `alert`; without it, behaviour is unchanged. `useDeleteInstrument` also invalidates `['instrument-search']` on success and on a 404.
- Escape: both confirmations listen for Escape on the document while open (S05.3 B2).
- e2e: `e2e/tests/search-delete.spec.ts`.

## Tickets

1. [FE-01 "Delete page" in each result row](fe/FE-01-row-delete.md)
2. [FE-02 Escape closes a confirmation from anywhere](fe/FE-02-escape-anywhere.md)
3. [FE-03 The delete-from-search journey](fe/FE-03-delete-journey.md)

## Known gaps

## Verification

**GREEN** · 2026-12-14 · Architect review Round 1 APPROVE. `pnpm verify` passed (format, lint, typecheck, unit, integration, build, docs-check). AC1–AC7 covered by `SearchPage.test.tsx`, `DeletePageConfirmation.test.tsx`, `MySubmissions.test.tsx` (AC6 request-deletion), and `e2e/tests/search-delete.spec.ts` (AC7/AC1/AC6 at both widths). No blocker or major findings.

## Changes
