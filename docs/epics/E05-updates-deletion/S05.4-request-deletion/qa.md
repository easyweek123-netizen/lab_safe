# QA: S05.4

## Run 1 · 2026-11-27 · verdict: PASS

`pnpm e2e`: 92 passed (desktop and mobile, includes the S05.4 journey, AC11)

| Check                                                                 | Role                | Result | Screenshot |
| --------------------------------------------------------------------- | ------------------- | ------ | ---------- |
| AC1 confirmation text, Escape returns focus, confirm, status, no button | contributor author  | ✅     | —          |
| AC2 public GET byte for byte the same while pending                   | anonymous           | ✅     | —          |
| AC3 queue row "Deletion request", name links to the request page      | admin               | ✅     | —          |
| AC4 request page content, "Delete page", note field, "Reject request" | admin               | ✅     | —          |
| AC5 empty note refused; reject with note; status; author sees note    | admin, author       | ✅     | —          |
| AC5/AC8 second reject 409; reviewed request shows no actions          | admin               | ✅     | —          |
| AC6 delete from request, request again (covered by e2e)               | author, admin       | ✅     | —          |
| AC7 anonymous 401, other contributor 403, foreign Origin 403, 404, 400, second request 409 | various | ✅ | —          |
| AC8 non-admin queue 403, malformed id 400, unknown id 404             | contributor, admin  | ✅     | —          |
| AC11 375 px: My submissions, confirmation, queue, request page: no sideways scroll | author, admin | ✅ | —  |
| Keyboard: Tab reaches "Request deletion" with visible outline, Enter confirms | contributor | ✅     | —          |
| Browser console shows no errors                                       | author, admin       | ✅     | —          |

Not exercised by hand (covered by passing automated tests only): AC9, AC10 failure alerts, an admin who is also the page's author.

No bugs found.
