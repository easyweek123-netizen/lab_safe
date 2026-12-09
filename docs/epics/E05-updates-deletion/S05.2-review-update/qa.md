# QA: S05.2

## Run 1 · 2026-11-26 · verdict: PASS

`pnpm e2e`: 86 passed (desktop and mobile projects, including `update-journey.spec.ts`)

Browser checks on `pnpm qa:serve` (test database), 1280 px and 375 px. Seeded: approved page "Rotary evaporator", a pending update renaming it "Rotary evaporator R-300", a pending new page "Centrifuge Z".

| Check | Role | Result | Screenshot |
| ----- | ---- | ------ | ---------- |
| AC1 queue: update marked "Update", new page "New", contributor and date, oldest first | admin | ✅ | — |
| AC2 h1 "Review an update", "Submitted by … on …", panel; "Show/Hide the live version"; sections "Update" and "Live version" side by side at 1280, stacked at 375; both show text and photo, live ends with "Last approved"; a new page keeps "Review a new page" and has no button | admin | ✅ | — |
| AC3 empty note refused; reject with note leaves the queue with the confirmation; author sees "Update", "Status: Rejected" and the note; public page unchanged | admin, author, anonymous | ✅ | — |
| AC4 author opens the rejected update, sees the fix form with the note and "Resubmit for review" → Pending, back in the queue; public page unchanged | author | ✅ | — |
| AC7, AC8 approve → confirmation links to the public page; new text, photo loaded, "Last approved 26 Nov 2026 by Setup Admin"; renamed address 404 | admin, anonymous | ✅ | — |
| AC5, AC6, AC9, AC10 | various | ✅ by e2e and integration tests (not repeated by hand) | — |
| 375 px: preview with live version and public page, no sideways scroll | admin, anonymous | ✅ | — |
| Keyboard: header, Approve, note, Reject, "Show the live version" reachable with visible focus | admin | ✅ | — |
| Console errors | all | ✅ (only the expected 404 for the old/renamed address) | — |

No bugs found.
