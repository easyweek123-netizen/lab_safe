# Review: S06.3

<!-- architect. blocker: an acceptance criterion broken, a refused role gets in, data lost or leaked, a test weakened.
     major: a named rule, edge case or screen state wrong, or a criterion without a real test.
     minor: anything else; it becomes a known gap. -->

## Round 1 · 2026-12-14 · verdict: APPROVE

`pnpm verify`: ✅ (reported by the main session: format, lint, typecheck, unit, integration, build, docs-check OK). `pnpm e2e` not included in this handoff; `e2e/tests/search-delete.spec.ts` is present and titled `S06.3 AC7 AC1 AC6`.

No blocker or major is open. No findings.

Also checked:

- **AC1–AC7** each have real tests titled `S06.3 AC<n>`: `SearchPage.test.tsx` (AC1 roles including while `me` loads or fails, AC2 open/Cancel/Escape/focus, AC3 success with count/URL, AC4 404 outcome, AC5 offline/401/403/500); `DeletePageConfirmation.test.tsx` (AC4 `onNotFound`, AC6 Escape after focus left and while "Deleting…"); `MySubmissions.test.tsx` (AC6 Escape on request-deletion after focus left and while "Sending…"); e2e journey (AC1, AC6, AC7) at both Playwright widths with keyboard-only admin steps and `expectFocusVisible`.
- **Delete-from-search design:** `SearchResultRow` shows `DeletePageConfirmation` (`headingLevel` 3) only for an approved admin from `useMe`; optional `onNotFound` for a 404; `SearchPage` holds the focused page-level `status` and clears it on the next search or filter change; `useDeleteInstrument` invalidates `['instrument-search']` on success and on a 404. Callers without `onNotFound` keep the S05.3 in-place 404 alert.
- **Escape (S05.3 B2 / C16):** both confirmations listen on `document` while open and remove the listener when closed or busy; Cancel-equivalent close (nothing sent, focus back on the opening button). Covered for the shared delete confirmation and for request-deletion; e2e moves focus to the header LabSafe link before Escape.
- **Contract:** no API change; search still uses S06.1 `GET /api/instruments` and S05.3 `DELETE /api/admin/instruments/:slug`. Failure texts remain `delete-messages.ts` (S05.3 AC7).
- Differences in the tickets' notes (`tabTo`, combined e2e title, second published page for role checks) match the code and do not break a criterion.

Where to look first: `apps/web/src/pages/search/SearchResultRow.tsx`, `apps/web/src/components/DeletePageConfirmation.tsx`, `e2e/tests/search-delete.spec.ts`
