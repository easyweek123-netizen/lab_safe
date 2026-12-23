# QA: S06.3

<!-- qa-engineer. PASS only if pnpm e2e passed and no blocker or major bug is open. -->

## Run 1 · 2026-12-14 · verdict: PASS

`pnpm e2e`: 110 passed (all widths: desktop 1280 × 800 and mobile 375 × 812)

**S06.3 e2e test:** `[desktop] tests/search-delete.spec.ts` ✅ · `[mobile] tests/search-delete.spec.ts` ✅

The `pnpm qa:serve` server was started manually (`node apps/api/dist/main.js` with `TEST_ENV`
vars, test database on port 5443) with one published page seeded through the app's HTTP API, to
allow browser AC checks. No seeded 50-page set exists yet (planned for S06.4).

| Check                                                               | Role                 | Result | Screenshot |
| ------------------------------------------------------------------- | -------------------- | ------ | ---------- |
| AC1 "Delete page" absent in result rows                             | anonymous            | ✅     | —          |
| AC1 "Delete page" absent in result rows                             | pending account      | ✅     | —          |
| AC1 "Delete page" absent in result rows                             | rejected account     | ✅     | —          |
| AC1 "Delete page" absent in result rows                             | approved contributor | ✅     | —          |
| AC1 "Delete page" present in each result row                        | admin                | ✅     | —          |
| AC2 Confirmation opens in row with h3 "Delete <name>?", focus on it | admin                | ✅     | —          |
| AC2 "Cancel" closes confirmation, focus returns to "Delete page"    | admin                | ✅     | —          |
| AC3 "Deleting…" shows with both buttons disabled                    | admin                | ✅     | —          |
| AC3 On success: status "<name> was deleted." focused, row gone, count drops | admin         | ✅     | —          |
| AC6 Escape from outside (header link) closes confirmation, nothing sent, focus returns | admin | ✅  | —          |
| AC7 e2e delete journey at 1280 px and 375 px (keyboard, Escape, role checks, no scroll) | admin/anon | ✅ | — |
| 375 px no horizontal scroll with confirmation open                  | admin                | ✅     | —          |
| Browser console: no errors                                          | admin                | ✅     | —          |

## Known gaps

- **AC4 / AC5** not checked in the live browser: testing a 404 "page already deleted" and
  the five error-state messages (offline, 401, 403, 500) requires a second admin or network
  manipulation; fully covered by `SearchPage.test.tsx` and `DeletePageConfirmation.test.tsx`
  component tests (Verification GREEN).
- **`pnpm qa:serve` seed absent**: the 50-page seed described in E06-D4 is planned for S06.4;
  it does not affect S06.3 correctness. Browser checks were run against one manually seeded page.
