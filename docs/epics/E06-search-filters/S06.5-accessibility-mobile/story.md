---
id: S06.5
epic: E06
title: Accessible and phone-friendly everywhere
type: feature
status: done # draft | building | in-review | qa | done
covers: [NFR3, NFR2]
points: 5
updated: 2026-12-14
---

# S06.5 Accessible and phone-friendly everywhere

| **Status** | see `status:` above |
| --- | --- |
| **Story points** | see `points:` above |
| **Epic criteria** | C12, C13, C14, C15, C17, C18, C19 |
| **Design** | [design.md](../design.md) |
| **UX/UI designs** | none |
| **Dependencies** | S06.2 (filters to audit), S06.3 (the admin's keyboard delete), S06.4 (the seed that `qa:serve` needs for Lighthouse) |

## User story

As a student who uses a keyboard, a screen reader or a small phone, I want search, the safety page and the rest of the app to work for me, so that I get the same safety information as everyone else.

## Acceptance criteria

- **AC1** Given `pnpm qa:serve` with the seed, When Lighthouse (mobile, accessibility only) runs on `/` with results and the "Filters" panel open, and on a seeded safety page with hazards, protective equipment and GHS pictograms, Then both score at least 90, and both scores are recorded in `qa.md` (M5).
  - The developer runs it once with `npx lighthouse` and fixes what it reports; the qa-engineer records the final scores. Lighthouse is not added as a dependency.
- **AC2** Given a student with the keyboard alone, When they Tab to the search box, type a unique seeded name and press Enter, open "Filters" with Enter, tick two values in one filter and one in another with Space, untick one of the two values of the first filter, press "Clear all" and open a result with Enter, Then every step works without a mouse, the focus is visible on every control it reaches, the button reads "Filters (2)" after the three ticks and still after the untick, and "Filters" after "Clear all", and the `status` holds the count after the search and after each tick and untick while the focus stays where it was.
- **AC3** Given search results and a safety page, When their images are checked, Then every instrument photo has the alt text "Photo of <name>" and every GHS pictogram image has its name as its alt text ("Flammable", "Harmful/irritant (exclamation mark)"), and a screen reader reads each pictogram's name once (open question E); hazard levels and hazards are shown as words, never by colour alone.
  - The name stays printed next to each symbol for sighted users (E04 C8); only the printed copy is hidden from screen readers.
  - The same holds for the pictogram checkboxes of the safety page form, whose names stay "Flammable" and so on, and for the admin's preview, which uses the same view.
- **AC4** Given the new-page form, the edit form and the fix form with a photo shown, When a keyboard user presses "Change photo" and chooses a file that is refused (too large or not JPEG or PNG), Then the focus stays on "Change photo" during the upload and after it, and the refusal is announced (S04.4 F1).
  - "Change photo" stays focusable while uploading (`aria-disabled`, a second press does nothing) instead of `disabled`.
- **AC5** Given the new-page form without a photo, When the contributor submits, Then the missing photo is announced once, by the form's error summary, not again by the photo field's live region (S04.4 F2).
  - The photo field's live region still announces its own upload refusals.
- **AC6** Given a published page posted by an approved contributor, When an anonymous visitor, another approved contributor and an approved admin open `/instruments/<slug>`, Then none of them sees "Suggest an update" (S05.1 F2).
- **AC7** Given a 375 px wide window, When an automated test visits every screen of the app signed out (`/`, `/signup`, `/login`, a safety page, "Page not found"), as an approved contributor (`/contribute`, the new-page, edit, fix and suggest-update forms) and as an admin (sign-ups, accounts, pages to review, a preview of a new page and of an update with the live version shown, a deletion request, and `/` with "Delete page" open), Then no screen scrolls sideways.
  - `/` is checked twice signed out: with the filters closed and with them open and values ticked in every group.
  - A pending account's notice at `/contribute` is included.

## Out of scope

- S02.2 F4 and S03.1 F2 (epic open question 9) and the other known gaps listed in the epic.
- Automated accessibility scanning in `pnpm verify` or `pnpm e2e` (Lighthouse is by hand, epic open question 8).

## API contract

No change.

| Method | Path | Who may call | Request → Response | Errors |
| ------ | ---- | ------------ | ------------------ | ------ |
| — | — | — | no new or changed endpoint | — |

## UI states

| Route | Loading | Empty | Error | Success |
| ----- | ------- | ----- | ----- | ------- |
| new-page, edit, fix forms (photo field) | "Uploading photo…" with "Change photo" still focused | — | the refusal announced once, focus on "Change photo"; a missing photo on submit announced once | as before |
| every screen | as before | as before | as before | no sideways scroll at 375 px; visible focus |

## Approach

- Photo field: `src/components/safety-page-form/PhotoField.tsx` as S04.4 F1 and F2 describe ([review](../../E04-review-publish/S04.4-form-messages/review.md)).
- Lighthouse fixes go where the report points; each one noted in FE-02's implementation notes.
- e2e: `e2e/tests/accessibility.spec.ts` (keyboard journey, C17) and `e2e/tests/every-screen-375.spec.ts` (only in the `mobile` project), reusing the account, review and search helpers.

## Tickets

1. [FE-01 Photo field focus and single announcement](fe/FE-01-photo-field-fixes.md)
2. [FE-02 Lighthouse run and fixes](fe/FE-02-lighthouse-fixes.md)
3. [FE-03 Keyboard, author-only action and 375 px checks](fe/FE-03-keyboard-and-375.md)

## Known gaps

## Verification

**GREEN** · 2026-12-14 · Architect review Round 1 APPROVE ([review.md](review.md)), no findings. `pnpm verify` passed. Lighthouse mobile a11y 100 on search (Filters open) and on a safety page with hazards/PPE/pictograms (FE-02). AC2–AC7 covered by titled component and e2e tests.

## Changes

- 2026-12-11 · `/design-epic` revision after the user's answers. AC2: the keyboard journey ticks two values in one filter and one in another, unticks one, and checks "Filters (n)". AC3: each GHS pictogram has its name as alt text, read once (open question E decided), also in the form's pictogram checkboxes. AC7: `/` with the filters open as well as closed.
