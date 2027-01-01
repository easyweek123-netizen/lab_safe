# QA: S07.1

<!-- qa-engineer. PASS only if pnpm e2e passed and no blocker or major bug is open. -->

## Run 1 · 2026-12-24 · verdict: PASS

`pnpm e2e`: 129 passed, 1 skipped (exit 0)

| Check | Role | Result | Screenshot |
| --- | --- | --- | --- |
| AC1 header link on every screen, h1, label, button, description, no cookie, 375 and 1280 px | anonymous, pending, rejected, approved, admin | ✅ | — |
| AC2 answer names "Heat-resistant gloves", one source link opens the public page, note | anonymous | ✅ | — |
| AC3 "I don't know" with the note and no link | anonymous | ✅ | — |
| AC4 pending page and pending update never quoted or cited; deleted page gone; stop words find nothing (through the API; the tools' text is left to the automated tests) | anonymous | ✅ | — |
| AC5 `cite`, `no-answer`, `loop` triggers; pending and deleted slugs dropped | anonymous | ✅ | — |
| AC6 markup shown as typed, only the source is a link, line breaks kept | anonymous | ✅ | — |
| AC7 empty and spaces, 500 limit typed and pasted, server 400 for bad input | anonymous | ✅ | — |
| AC8 loading text, `aria-disabled`, nothing sent twice, reply replaced | anonymous | ✅ | — |
| AC9 500, 429, 502, bad body, not JSON, connection reset, offline, 20 s timeout (20.5 s); asking again works | anonymous | ✅ | — |
| AC10 five identical bodies; other origin, text and form posts 403 | anonymous, pending, rejected, approved, admin | ✅ | — |
| AC11 no cookie, no storage, question not in the address or the server log (database search left to the integration test) | anonymous | ✅ | — |
| AC12 keyboard only, visible focus, focus stays when the reply arrives, polite live region | anonymous | ✅ | — |
| AC12 Lighthouse 13.8.0 accessibility, mobile, `/assistant`: 100 on page load, 100 with an answer shown (snapshot) | anonymous | ✅ | — |
| AC13 assistant journey and every-screen 375 px (`pnpm e2e`) | anonymous | ✅ | — |
| 375 px: nothing scrolls sideways on `/assistant` in any state, or under the changed header | all | ✅ | — |
| Browser console: no errors beyond the failures forced for AC9 and the expected 404 of an unknown page | all | ✅ | — |

No bugs.

How this run differed from the steps:

- The Playwright browser tools did not connect; the checks ran as scripts on the project's Playwright library (Chromium). The screen-reader announcement was checked through the live region's markup, not with a screen reader.
- `pnpm qa:serve` built and reset `labsafe_test`, then hung before starting the app: `tsx` waited on a file under `node_modules` that iCloud had evicted (`dataless`). The same built app was started with `node apps/api/dist/main.js` and the settings of `e2e/test-env.ts`, and seeded with the same `seedSearchPages()` (50 pages). This is a problem of this computer, not of the story.
