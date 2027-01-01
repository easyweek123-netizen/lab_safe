# QA: S07.3

<!-- qa-engineer. PASS only if pnpm e2e passed and no blocker or major bug is open. -->

## Run 1 · 2026-12-27 · verdict: PASS

`pnpm e2e`: 135 passed, 1 skipped (the desktop run of the mobile-only every-screen test). A first attempt on 2026-12-26 failed in the seed setup and ran nothing else: the Mac went to sleep during the run (the 180 s test took 17.5 min; the error was "End of central directory record signature not found"). The rerun with the computer kept awake passed, so no bug is filed.

Stand-in model (`AI_PROVIDER=fake`), `pnpm qa:serve` on `labsafe_test`.

| Check                                                                                                                                                | Role      | Result | Screenshot |
| ---------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | ------ | ---------- |
| AC1 by hand, `AI_HOURLY_LIMIT=2`: two questions in browser 1 (Playwright) answered; the third from browser 2 (Claude desktop browser, other agent, no cookie) got the busy `alert`, no answer, no note; the API gave 429 `ASSISTANT_BUSY`. "Not sent to the model" is not visible by hand (covered by the tests) | anonymous | ✅     | —          |
| AC2 (needs a previous hour's row; no database command run, so by `pnpm e2e` and the architect-reported `pnpm verify` only)                            | —         | not checked by hand | —          |
| AC3: `AI_HOURLY_LIMIT` 0, -1, 2.5, abc each stop the start-up with one line naming it; unset starts (default 100 is covered by the tests)             | admin     | ✅     | —          |
| AC4: empty, blank and 501-character questions got 400 and did not count (two questions were still answered afterwards at limit 2)                     | anonymous | ✅     | —          |
| AC5: one question left, two sent at once: one answered, one 429; the next one 429                                                                    | anonymous | ✅     | —          |
| AC6: `[[fake:provider-error]]`, `[[fake:rate-limit]]`, `[[fake:slow]]` (15.0 s) gave the same 429 body; one warning line each with the kind only; a bad `AI_TIMEOUT_MS` stops the start-up | anonymous | ✅     | —          |
| AC7: model failure shows the busy `alert`, then `/` lists the pages and "Hot plate stirrer Rhine" opens with its photo                                | anonymous | ✅     | —          |
| AC8 (database inspection; no database command run, so by the tests only)                                                                             | —         | not checked by hand | —          |
| `/assistant` busy state at 375 px: no sideways scroll                                                                                                | anonymous | ✅     | —          |
| Keyboard only: header link, question box and "Ask" reachable with a visible outline; Enter on "Ask" shows the busy `alert` and keeps focus            | anonymous | ✅     | —          |
| Console: no errors other than the browser's own "429" resource line for the refused requests                                                          | anonymous | ✅     | —          |

No bugs.
