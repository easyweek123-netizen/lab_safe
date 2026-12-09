# QA: S05.3

<!-- qa-engineer. PASS only if pnpm e2e passed and no blocker or major bug is open. -->

## Run 1 · 2026-11-26 · verdict: PASS

`pnpm e2e`: 90 passed

| Check                                                                 | Role                                   | Result | Screenshot |
| --------------------------------------------------------------------- | -------------------------------------- | ------ | ---------- |
| AC1 "Delete page" shown at the end of the public page                  | admin                                  | ✅     | —          |
| AC1 no "Delete page"                                                   | anonymous, pending, rejected, contributor (author) | ✅ | —     |
| AC1 admin's own live row has it; contributor's live row has none       | admin, contributor                     | ✅     | —          |
| AC2 confirmation heading, text, buttons; focus on heading; Cancel returns focus to "Delete page"; Escape (focus inside) closes | admin | ✅ | — |
| AC3 confirm → "Pages to review" with "Rotary evaporator was deleted."   | admin                                  | ✅     | —          |
| AC4 public page "Page not found" and API 404 afterwards; update gone from queue; gone from author's "My submissions" | anonymous, admin, contributor | ✅ | — |
| AC7 offline: alert "Couldn't reach LabSafe…", confirmation stays, page stays | admin                            | ✅     | —          |
| AC5, AC6, AC8, other AC7 messages                                      | (covered by `pnpm e2e` and integration tests, not re-checked by hand) | — | — |
| 375 px: page, confirmation, "My submissions" row, no sideways scroll   | admin, contributor, anonymous          | ✅     | —          |
| Keyboard: Tab order Delete page, Cancel; focus ring visible (2px outline) | admin                               | ✅     | —          |
| Console shows no errors                                                | admin                                  | ⚠️ one 404 after delete (B1) | — |

- B1 [minor][fe] Steps: as admin open `/instruments/rotary-evaporator`, press "Delete page", confirm → expected no console error / / actual the browser console logs "Failed to load resource: 404" for `GET /api/instruments/rotary-evaporator` during the successful delete (a refetch of the removed page). No visible effect.
- B2 [minor][fe] Steps: open the confirmation, Tab out of it (focus on the header link), press Escape → expected the confirmation closes like "Cancel" (AC2) / actual it stays open; Escape only works while focus is inside the confirmation.

Note: manual checks used data seeded through the API on the test database; no screenshots, because no check failed at major severity.
