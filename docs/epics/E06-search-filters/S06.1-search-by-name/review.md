# Review: S06.1

<!-- architect. blocker: an acceptance criterion broken, a refused role gets in, data lost or leaked, a test weakened.
     major: a named rule, edge case or screen state wrong, or a criterion without a real test.
     minor: anything else; it becomes a known gap. -->

## Round 1 · 2026-12-13 · verdict: APPROVE

`pnpm verify`: ✅ (reported by the main session: format, lint, typecheck, unit, integration, build, docs-check OK). `pnpm e2e` not included in this handoff; `e2e/tests/search.spec.ts` and the updated smoke checks are present and titled `S06.1 AC<n>`.

No blocker or major is open. No findings.

Also checked:

- **AC1–AC13** each have real tests titled `S06.1 AC<n>`: shared schemas and `like-pattern` unit (AC2, AC3, AC11); `search.int.test.ts` (AC1–AC4, AC11); `search-leaks.int.test.ts` (AC7–AC10, identical bodies for anonymous, pending, rejected, author and admin); `SearchPage.test.tsx` (AC1, AC2, AC4–AC6, AC11, AC12); e2e journey (AC1, AC6, AC7, AC10, AC13) at both Playwright widths.
- **E06-D1 / R1:** `PublishedInstrumentsQuery.search` starts from `instruments`, joins the revision only through `published_revision_id` with `status = 'APPROVED'`, takes no caller, selects the five public fields, orders by `lower(name), slug`, and binds an escaped `ILIKE … ESCAPE '\'` pattern. Pending/rejected new pages, pending/rejected updates (name, manufacturer, photo, hazard level), approved updates, deletion requests and deletes are covered through the real routes.
- **Contract:** `InstrumentSearchQuery` / `InstrumentSearchResult` / `InstrumentSearchResults` and `SEARCH_TEXT_MAX` in shared; controller `@Public()` `@Get()` with `ZodValidationPipe`; mapper `toInstrumentSearchResult`; web validates with the same schemas via `apiGet`.
- **UI states:** `/` is `SearchPage`; URL `q` is the state with `replace` (E06-D3); one `role="status"` for Searching… / count / empty texts; alert + Retry only while there is no data to show (E03-D7); `networkMode: 'always'`, no retry; rows use name link, lazy fixed photo, lab room line and `HazardLevelBadge`. No filters or row delete (out of scope).
- Differences in the tickets' notes (raw-row mapper, LabRoom not yet in `forFeature`, FormData test shim, `SearchForm` submit from FormData) match the code and do not break a criterion.

Where to look first: `apps/api/src/modules/instruments/published-instruments.query.ts` (`search`), `apps/web/src/pages/search/SearchPage.tsx`, `e2e/tests/search.spec.ts`
