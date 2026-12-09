# QA: S05.1

## Run 1 · 2026-11-26 · verdict: PASS

`pnpm e2e`: 76 passed

| Check                                                                           | Role              | Result | Screenshot |
| ------------------------------------------------------------------------------- | ----------------- | ------ | ---------- |
| AC1 "Suggest an update" on the live row of My submissions                       | author            | ✅     | —          |
| AC1 no row or action for a second approved contributor                          | other contributor | ✅     | —          |
| AC2 h1, form filled with every live field, photo shown, "Submit for review"     | author            | ✅     | —          |
| AC4 cleared Name: error summary and field message, stays on the page            | author            | ✅     | —          |
| AC3 changed Safe operation and photo: confirmation, "Update", "Status: Pending" | author            | ✅     | —          |
| AC5 "Suggest an update" again opens the update (edit form, "Save changes")      | author            | ✅     | —          |
| AC5 direct address: "already has an update in progress", "Open your update"     | author            | ✅     | —          |
| AC7 non-author on the suggest address: message, no form                         | other contributor | ✅     | —          |
| AC8 public page keeps old text and photo; API body has no new text              | anonymous         | ✅     | —          |
| AC8 new photo 404 for anonymous, 200 for the author                             | anonymous, author | ✅     | —          |
| AC10 unknown slug "Page not found"; anonymous gets the log-in redirect          | author, anonymous | ✅     | —          |
| 375 px: /contribute, suggest page, open-update message                          | author            | ✅     | —          |
| Keyboard: link reached by Tab, focus visible, form tabbed, submit by Enter      | author            | ✅     | —          |
| Browser console shows no errors (only the expected 404 of the unknown slug)     | author, anonymous | ✅     | —          |

Not checked in the browser (covered by integration tests): the 409 race, a second tab's alert, and the offline, 401, 403 and 500 messages.

No bugs.
