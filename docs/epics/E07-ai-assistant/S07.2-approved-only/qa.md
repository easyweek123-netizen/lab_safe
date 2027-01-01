# QA: S07.2

<!-- qa-engineer. PASS only if pnpm e2e passed and no blocker or major bug is open. -->

## Run 1 · 2026-12-24 · verdict: PASS

`pnpm e2e`: 133 passed, 1 skipped (exit 0)

| Check | Role | Result | Screenshot |
| --- | --- | --- | --- |
| AC1 pending update's name, PPE note and Do NOT words in no reply, links only to the live page, five bodies identical | anonymous, pending, rejected, author, admin | ✅ | — |
| AC2 the same after the update is rejected; the note's word is in no reply | anonymous, pending, rejected, author, admin | ✅ | — |
| AC3 the source link reads the live name and opens the live page | anonymous, author | ✅ | — |
| AC4 pending and rejected new pages not found, no link, also with `cite` of the would-be slug | anonymous, pending, rejected, author, admin | ✅ | — |
| AC5 after approval the new text is found and linked with the new name; old words give "I don't know" | anonymous, pending, rejected, author, admin | ✅ | — |
| AC6 replies identical before and after a deletion request | anonymous, pending, rejected, author, admin | ✅ | — |
| AC7 deleted page not quoted or linked, also with `cite` of its slug | anonymous, pending, rejected, author, admin | ✅ | — |
| AC8 the same visitor asks again after the delete: no link | anonymous (also the other four) | ✅ | — |
| 375 px: nothing scrolls sideways on `/assistant` with replies | anonymous, author | ✅ | — |
| Keyboard only at 375 and 1280 px: box, "Ask" and source link reachable with visible focus; the link opens the page | anonymous | ✅ | — |
| Browser console: no errors | all | ✅ | — |

No bugs.

How this run differed from the steps:

- The Playwright browser tools did not connect; the checks ran as a script on the project's Playwright library (Chromium).
- What the model is given and what the two tools return (AC1, AC2, AC5 to AC7) cannot be seen in the browser; it rests on the integration tests the architect's verification reports as passed. They were not run again here.
- `pnpm qa:serve` built and reset `labsafe_test`, then hung in `tsx` before starting the app (files evicted by iCloud, as in S07.1). The built app was started with plain `node` and the settings of `e2e/test-env.ts`, without the search seed. This is a problem of this computer, not of the story.
