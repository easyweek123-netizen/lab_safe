# Review: S06.2

<!-- architect. blocker: an acceptance criterion broken, a refused role gets in, data lost or leaked, a test weakened.
     major: a named rule, edge case or screen state wrong, or a criterion without a real test.
     minor: anything else; it becomes a known gap. -->

## Round 1 · 2026-12-14 · verdict: APPROVE

`pnpm verify`: ✅ (reported by the main session: format, lint, typecheck, unit, integration, build, docs-check OK). `pnpm e2e` not included in this handoff; `e2e/tests/search-filters.spec.ts` is present and titled `S06.2 AC<n>`.

No blocker or major is open. No findings.

Also checked:

- **AC1–AC8** each have real tests titled `S06.2 AC<n>`: shared `InstrumentSearchQuery` / `FILTER_VALUES_MAX` (AC4, AC6); `search-filters.int.test.ts` (AC4, AC6); `search-leaks.int.test.ts` filter cases (AC5, identical bodies for anonymous, pending, rejected, author and admin); `search-query.test.ts` and `SearchFilters.test.tsx` (AC1–AC3, AC6, AC7); e2e journey (AC2, AC5, AC8) at both Playwright widths.
- **E06-D1 / E06-D5 / R1:** `PublishedInstrumentsQuery.search` joins only through `published_revision_id` with `status = 'APPROVED'`; category / room / level use `IN (…)`; hazard and PPE use `EXISTS … IN (…)` so a page matching two values is listed once; room ids are checked with one `countBy` before the search; takes no caller. Pending/rejected new pages, pending/rejected updates (every filter), new+live together, approved update, deletion request and deleted page are covered through the real routes.
- **Contract:** `FILTER_VALUES_MAX`, five optional repeatable filters on `InstrumentSearchQuery`, wire format via `append` / `getAll` (no `[]` or commas); controller `@Public()` `@Get()` with `ZodValidationPipe`; unknown room → 400 `VALIDATION_FAILED` on `labRoomId`.
- **UI states:** `SearchFilters` disclosure (`aria-expanded` / `aria-controls`) closed unless the address has a filter; "Filters (n)" counts active filters; "Clear all" first while active, focus back on "Filters"; five `ChoiceGroup`s of `Checkbox`es in list order; rooms from `useMetaLists` with "Loading filters…" / filters alert + Retry; filter change applies draft text (open question C); address written with `replace`; status passes through "Searching…" without moving focus; bad address values reach the server unvalidated (AC6).
- Differences in the tickets' notes (`SearchPage.test.tsx` unchanged, draft via `onDraftChange`, raw `InstrumentSearchParams`, e2e click vs check/uncheck, `LOW` training fields) match the code and do not break a criterion.

Where to look first: `apps/api/src/modules/instruments/published-instruments.query.ts` (`search`), `apps/web/src/pages/search/SearchFilters.tsx`, `e2e/tests/search-filters.spec.ts`
