---
status: approved
updated: 2027-01-01
---

# LabSafe PRD

Source brief: [LabSafe_Required_Features.pdf](../../LabSafe_Required_Features.pdf). This PRD is the single source of requirements; if it and the brief disagree, the PRD wins and the difference is listed in §7.

## 1. Problem and desired impact

**In the user's words:** *"We want to build a safety app where contributors can upload the safety instructions for chemistry lab instruments and chemicals. We need to identify correct data hierarchy and structure so we cover all aspects important in lab. We are particularly conscious about how to structure information so we dont miss out details which are important in chemistry lab environment i.e. hazard level etc. Since i am not a chemistry expert, i shall rely on you about what factors to consider. Also students should be able to find safety instruction under 3 sec. No Instruction should be visible to students without admin approval"*

**Stated precisely:**

1. **Complete structure.** Every instrument has one safety page with the same fixed structure, based on university equipment SOP templates and the GHS hazard system. The structure cannot be submitted with a safety-critical part missing. Those parts are the hazard level, the hazards, the protective equipment, the training required, the emergency steps, the location of the emergency equipment, and who to call.
2. **Fast.** From submitting a search, the correct safety page is fully displayed within **3 seconds** (p95, system time).
3. **Approval first.** Unapproved content never reaches a student by any route: search, page link, photo link, or the AI assistant. While a page is being updated, students keep seeing the last approved version.

Chemical pages are not part of this release. Chemicals appear only through an instrument's hazards: the "Chemical exposure" hazard type and the optional GHS pictograms.

## 2. Personas

| Persona | Context | Job to be done |
| --- | --- | --- |
| **Student (Ali)**, "User" | First-year or visitor, often on a phone at the bench. No account. | Find the page in seconds; see at a glance how dangerous the instrument is, what to wear, and what to do in an emergency. |
| **Contributor (Sara)** | Lab member with an admin-approved account. Knows the instrument, not the software. | Write or improve a page without forgetting anything important; see whether it was accepted. |
| **Admin** | Lab lead or teacher, responsible for lab safety. | Admit trusted contributors, check every page before students see it, remove old instruments, share the admin role. |

## 3. Research

**University lab SOP templates (Berkeley, Stanford, UTSA).** *We borrow* their fixed sections (hazards, PPE, emergency steps with a phone number and the location of the eyewash, shower and extinguisher, required training) and putting the emergency contact on the first screen. *We avoid* long forms and signature pages. Sources: [Berkeley](https://ehs.berkeley.edu/publications/standard-operating-procedure-sop-template-general), [Stanford](https://ehs.stanford.edu/wp-content/uploads/SOP-template.docx), [UTSA](https://research.utsa.edu/compliance/_documents/_LabSafety/SOP%20Guidance%20UTSA%202023.pdf).

**Equipment SOP templates (UMBC, Nazarbayev University).** *We borrow* hazards that go beyond chemicals (electrical, moving parts, pressure, heat) and machine-specific training before first use. *We avoid* industrial lock-out procedures. Sources: [UMBC](https://safety.umbc.edu/wp-content/uploads/sites/507/2026/04/SOP-Template-Tools-Equipment-Machinery.docx.pdf), [NU](https://regulations.nu.edu.kz/bitstream/123456789/482/1/Standard%20Operating%20Procedure%20Template%20for%20laboratory%20equipment.pdf).

**GHS labels and the 16-section SDS.** *We borrow* the 9 GHS pictograms as a fixed list, and the idea of one overall severity word (GHS uses "Danger" or "Warning"), which becomes our hazard level. *We avoid* full hazard and precautionary statement catalogues, which belong to chemical pages (OUT). Sources: [Illinois DRS](https://www.drs.illinois.edu/SafetyLibrary/ChemicalHazardClassification), [Columbia](https://research.columbia.edu/sites/default/files/content/EHS/Lab%20Safety/GHSFlyer1.pdf).

**NFPA 704 fire diamond.** *We borrow* a small severity scale you can read at a glance, and never show severity by colour alone. *We avoid* its four separate 0–4 ratings, which are too fine-grained for contributors who are not safety experts. Source: [NFPA 704](https://en.wikipedia.org/wiki/NFPA_704).

**PubChem Laboratory Chemical Safety Summary.** *We borrow* one consistent layout for every entry, so readers always know where to look. *We avoid* external data links (PubChem linking is CAN DO). Source: [Cornell library](https://physicalsciences.library.cornell.edu/database/lcss-laboratory-chemical-safety-summary/).

**Chemwatch / GoldFFX SDS portals.** *We borrow* search by name, then filter, and easy read access. *We avoid* inventory modules and requiring a login just to read. Source: [Univ. of Melbourne](https://safety.unimelb.edu.au/safety-topics/chemical-safety/chemwatch).

**Confluence approval workflows (Comala).** *We borrow* this pattern: the approved version stays live at the same URL, and an edit becomes a draft that viewers never see, even through search, until it is approved. *We avoid* multi-stage workflows. Source: [Comala docs](https://appfire.atlassian.net/wiki/spaces/SUPPORT/pages/2021359631/Managing+draft+and+published+content+visibility+in+the+Comala+Document+Management+app+Data+Center).

**Grounded documentation assistants (kapa.ai).** *We borrow* answering only from our own pages, citing every answer, and saying "I don't know" when the pages don't cover a question. *We avoid* analytics dashboards. Source: [kapa.ai](https://www.kapa.ai/library/how-to-reduce-hallucinations-in-a-documentation-chatbot).

**Nielsen response-time limits.** Results within 1 s keep the user's flow of thought, and 10 s is where attention drifts. Our 3 s end-to-end target sits well inside that range. Source: [NN/g](https://www.nngroup.com/videos/3-response-time-limits-interaction-design/).

## 4. Requirements

### 4.1 What a safety page contains

Fields marked ✓ are required before a page can be submitted (R3).

**Identity**

| Field | Req. | Notes |
| --- | --- | --- |
| Name | ✓ | e.g. "Rotary evaporator"; searchable |
| Photo | ✓ | One JPEG or PNG, ≤ 5 MB |
| Manufacturer, model | | Searchable |
| Category | ✓ | Fixed list (§4.2) |
| Lab room | ✓ | Fixed list |
| Short description | ✓ | What it does, 1–3 sentences |
| Responsible person | ✓ | Name and contact (email or phone extension) |

**Risk at a glance**

| Field | Req. | Notes |
| --- | --- | --- |
| Hazard level | ✓ | Low / Medium / High (R5). Badge with word and icon, never colour alone |
| Training required before first use | ✓ | Yes/no, and who gives it |

**Hazards and protection**

| Field | Req. | Notes |
| --- | --- | --- |
| Hazard types | ✓ | One or more from §4.2, each with a short note on how it arises. Or explicitly "No significant hazards" |
| GHS pictograms | | Zero or more, for chemicals typically used with the instrument |
| PPE items | ✓ | One or more from §4.2, each with an optional note (e.g. "nitrile, ≥ 0.11 mm"). Or explicitly "No PPE beyond standard lab attire" |

**Guidelines (always in this order)**

| Section | Req. | What the contributor is prompted to cover |
| --- | --- | --- |
| Before use | ✓ | Training, inspection, PPE, ventilation, setup |
| Safe operation | ✓ | Steps, operating limits (temperature, pressure, speed), clean-up and waste, normal shutdown |
| Do NOT | ✓ | Prohibited actions, incompatible materials, known misuse |
| Emergency & first aid | ✓ | Emergency shutdown; fire, spill, skin or eye contact, inhalation, injury |

**Emergency info**

| Field | Req. | Notes |
| --- | --- | --- |
| Emergency phone number | ✓ | Shown at the top of the Emergency section |
| Nearest emergency equipment | ✓ | Eyewash, safety shower, fire extinguisher, spill kit, first-aid kit, emergency stop: each one a location or "not applicable" |

**System:** last-approved date and approver, set automatically on approval.

### 4.2 Fixed lists (R4)

- **Hazard types:** Electrical · Hot surface / heat · Cryogenic / extreme cold · High pressure / compressed gas · Vacuum / implosion · Fire / flammable vapour · Chemical exposure (toxic, corrosive, irritant) · UV radiation · Laser · Ionizing radiation (X-ray) · Strong magnetic field · Moving or rotating parts · Glass breakage / sharps · Noise · Biological
- **PPE:** Safety glasses · Splash goggles · Face shield · Lab coat · Flame-resistant lab coat · Chemical-resistant gloves · Heat-resistant gloves · Cryogenic gloves · Cut-resistant gloves · Laser safety eyewear · UV-protective eyewear · Hearing protection · Respirator · Closed-toe shoes
- **GHS pictograms:** Explosive · Flammable · Oxidizing · Compressed gas · Corrosive · Toxic (skull) · Harmful/irritant (exclamation mark) · Health hazard · Environmental hazard
- **Categories:** Heating & thermal · Separation & evaporation · Analytical & spectroscopy · Pressure & vacuum · Cooling & cryogenic · Mixing & centrifugation · Ventilation & containment · Other
- **Lab rooms:** set once in the initial data

### 4.3 User stories

Priority: MUST = built and accepted · SHOULD = only if time allows, via `/change-request` · OUT = not built.

**Student**

| ID | Requirement | Persona | Priority | Product-level acceptance |
| --- | --- | --- | --- | --- |
| US1 | Search instruments by name | Student | MUST | Public search, no login. Matches name, manufacturer or model, regardless of case. Each result shows name, photo, room and hazard badge. A clear "no results" message when nothing matches. |
| US2 | Filter by category, lab room, hazard type, PPE and hazard level | Student | MUST | Filters combine with each other and with search; the number of active filters is shown; one click clears all. |
| US3 | Open a safety page | Student | MUST | Shows every §4.1 field. On a 375 px phone, the hazard level, training, hazards, PPE and emergency number are visible without scrolling. |
| US4 | Read the four guideline sections | Student | MUST | Before use · Safe operation · Do NOT · Emergency & first aid, always in that order. The Emergency section shows the phone number and the emergency equipment locations. |
| US5 | Ask the AI assistant | Student | MUST | Answers come only from approved pages and link to them. An uncovered question gets "I don't know". Every answer shows "Always check the safety page and ask the responsible person." |

**Contributor**

| ID | Requirement | Persona | Priority | Product-level acceptance |
| --- | --- | --- | --- | --- |
| US6 | Sign up and wait for approval | Contributor | MUST | After sign-up the user sees "waiting for approval" and cannot create pages until approved. A rejected account can never create content. |
| US7 | Add a new safety page | Contributor | MUST | The form covers §4.1. Missing required fields are named. A submitted page shows as "pending" and is invisible to the public. |
| US8 | Suggest an update | Contributor (the page's author) | MUST | Only the contributor who posted the page can suggest an update. They edit a copy of the page. Students see the old version until approval, then the new version with a new approval date. An update that changes the name renames the original page. |
| US9 | See my submissions' status | Contributor | MUST | Lists every new page, update and deletion request as pending, approved or rejected. A rejected item shows the admin's note; a rejected page or update can be fixed and resubmitted. An approved deletion request leaves the list with its page (US13). |

**Admin**

| ID | Requirement | Persona | Priority | Product-level acceptance |
| --- | --- | --- | --- | --- |
| US10 | Approve or reject sign-ups | Admin | MUST | A list of pending sign-ups; approve or reject each one. |
| US11 | One list of pending pages, updates and deletion requests | Admin | MUST | Oldest first, each marked "new", "update" or "deletion request", with the contributor and the date. |
| US12 | Preview, then approve or reject with a note | Admin | MUST | The preview looks exactly like the public page; for an update, the live version can be opened next to it. A rejection needs a note. Approval publishes immediately. |
| US13 | Delete a page | Admin, Contributor | MUST | Only a published page can be deleted, only by an admin, from the page itself or its row in any list of pages. After confirmation, the page is gone from search, its URL shows "not found", and the assistant no longer uses it. The page's author, if a contributor, can request deletion: the request appears in the admins' list (US11), the page stays public until an admin deletes it, and an admin can reject the request with a note. |
| US14 | Make or remove admins | Admin | MUST | An approved contributor can be promoted and an admin demoted. The last admin cannot be demoted. |

### Rules

| ID | Rule | Priority | Product-level acceptance |
| --- | --- | --- | --- |
| R1 | Nothing is published without admin approval | MUST | Anonymous visitors get "not found" for the URL or photo of any pending, rejected or draft content. Text that exists only in a pending update is never found by search or the assistant. |
| R2 | One shared hourly AI message limit for the whole site | MUST | Once the limit is reached (configurable, default 100 per hour), the assistant says "try again later" until the hour resets. |
| R3 | A page cannot be submitted incomplete | MUST | Every ✓ field in §4.1 is required. "No significant hazards" and "No PPE beyond standard lab attire" must be chosen explicitly. |
| R4 | Fixed lists only | MUST | Hazards, PPE, pictograms, categories and rooms come only from §4.2. Free text is allowed only in the notes. Editing the lists in the app is OUT. |
| R5 | Hazard level definitions | MUST | **High:** misuse can cause serious injury or death, or training is needed before first use (high voltage, cryogens, pressure vessels, class 3B/4 lasers, X-ray). **Medium:** misuse can cause an injury that needs first aid or medical care (hot surfaces, glass under vacuum, corrosive splashes). **Low:** minor risk with standard lab PPE. The definitions are shown next to the field. A page with training required cannot be Low. |
| R6 | At most one pending update per page | MUST | While an update is pending, its author can keep changing it, and an admin who opens it always sees the latest version. No second update of the page can be started. |

### Non-functional

| ID | Requirement | Priority | Acceptance |
| --- | --- | --- | --- |
| NFR1 | Speed: from search to page fully shown ≤ 3 s, and results ≤ 1 s (p95) | MUST | M1 and M2 met |
| NFR2 | Mobile: usable at 375 px wide, with no horizontal scrolling | MUST | Browser tests run at 375 px and at desktop width |
| NFR3 | Accessibility: WCAG 2.1 AA basics; hazard information never by colour alone | MUST | M5 met; pictograms have alt text |
| NFR4 | Security: hashed passwords; every role check on the server; contributors edit only their own drafts, and suggest updates or request deletion only for pages they posted | MUST | Tests show that students, pending contributors and contributors are refused every admin action, every action on someone else's draft, and every update or deletion request for a page someone else posted |
| NFR5 | Privacy (GDPR): accounts store only name, email and password hash; no tracking cookies | MUST | Only strictly necessary cookies; no other personal data stored |
| NFR6 | Interface in English | MUST | All text is English |

## 5. Impact metrics

| ID | Metric | Target | When |
| --- | --- | --- | --- |
| M1 | Search submitted → correct page fully shown | ≤ 3 s (p95) | Search epic and release |
| M2 | Search response time | ≤ 1 s (p95) | Search epic and release |
| M3 | Unapproved content visible to the public | 0 leaks | Every epic touching publishing, search or the assistant, and release |
| M4 | Approved pages with every required field | 100% | Release |
| M5 | Lighthouse accessibility, mobile | ≥ 90 | Public pages epic and release |
| M6 | Assistant grounded in approved pages | see below | Assistant epic and release |

**How each metric is measured:**

- **M1 and M2 (the user's "under 3 seconds" goal).** An automated timed Playwright test runs on the `pnpm e2e` stack with at least 50 seeded pages. It runs 20 queries and opens the top result each time. It records the time from submit until the results appear (M2) and the time until the page has finished rendering (M1).
- **M3 (the user's "no visibility without approval" goal).** Automated tests act as an anonymous visitor against pending, rejected and updated pages. They try search, the page URL, the photo URL and an assistant question.
- **M4 (the user's "don't miss important details" goal).** A database query over approved pages at release, plus the automated tests for R3.
- **M5.** A Lighthouse run against the `pnpm qa:serve` copy, on the search page and on one safety page.
- **M6.** A scripted set of 20 questions against seeded data: 15 that the pages answer and 5 that they don't. The target is at least 14 of 15 citing the right approved page, 5 of 5 answering "I don't know", and 0 answers citing an unapproved page. The result is recorded in the epic's `qa.md`.

## 6. Out of scope

- **Chemical safety pages** (CAS number, hazard and precautionary statements, storage, SDS). Decided by the user on 2026-10-29; they can be added later through `/change-request`.
- Every CAN DO item from the brief: QR stickers, specs table, manual PDF, safety quiz, booking, out-of-service status, PubChem linking, change history, printable briefing, saved chat history, other languages, Google login.
- Password reset and all email notifications.
- Editing the fixed lists in the app; more than one photo per page; annual-review reminders.

## 7. Assumptions, risks, open questions

**Deliberate differences from the brief**

- The brief's "instruments and chemicals" is narrowed to instruments only.
- A **hazard level** field (R5) and a hazard-level filter in US2 are new. This answers the user's hazard-level concern.
- A page has more structure than brief §5: training required, a note per hazard, optional GHS pictograms, a note per PPE item, the emergency phone number and the emergency equipment locations.
- New rules R3 to R6.
- Search also matches manufacturer and model.
- Only the page's author can suggest an update (US8). The brief has contributors who "add and update safety pages" and suggest an update "to an existing page". Decided by the user on 2026-11-26.
- A contributor can request the deletion of their own page; only an admin deletes (US13). The brief has only admins deleting. Decided by the user on 2026-11-26.

**Assumptions**

- About 20 to 100 instruments; performance is measured with at least 50 seeded pages.
- The first admin comes from the setup data.
- A forgotten password is resolved by an admin outside the app.
- An admin may approve their own submission, because a small lab may have only one admin.

**Risks**

- *Wrong AI safety advice.* Mitigation: answers come only from approved pages, always with a citation and the "check the page" note; M6 is measured.
- *The hazard level is a judgement call.* Mitigation: the R5 definitions and the admin's review.
- *AI cost and availability.* Mitigation: the R2 limit; search works without the assistant.
- *One developer, about 4 weeks.* Mitigation: strict OUT; SHOULD items only through `/change-request`.

**Open questions**

- Should an admin be prevented from approving their own work (four-eyes rule)? Current choice: no.
- What are the real lab rooms? Current choice: placeholders in the initial data, replaced before the demo.

## 8. Acceptance log

### E01 · 2026-10-30 · GREEN

- **NFR6** (interface in English): met. Product acceptance: all user-visible text is English. Evidence: `apps/web/index.html` `lang="en"`; epic QA Run 1 (E01-QA-1, E01-QA-2) shows English copy on home and not-found; S01.2 architect **GREEN** (AC3, AC7–AC9 manual QA); S01.3 e2e smoke TC-6.1–TC-9.1 pass at desktop and 375 px.
- **NFR2** (mobile at 375 px): met for E01 scope — browser tests run at **375 × 812** and **1280 × 800**. Product acceptance: Playwright projects at both widths; no horizontal scrolling on public pages at 375 px. Evidence: `e2e/playwright.config.ts` desktop + mobile projects; `pnpm e2e` **10 passed** (2026-10-30); [qa.md](../epics/E01-foundation/qa.md) Run 1 **PASS** (17/17), E01-EC-3, E01-QA-5 (`scrollWidth` = `clientWidth` = 375); S01.3 **GREEN** (AC5–AC9).
- **M1–M6:** none due in E01 (metrics scheduled for search, public pages, assistant, publishing epics, or release per §5).
- **Exit criteria:** all six ticked in [epic.md](../epics/E01-foundation/epic.md); architect Verification **GREEN** 2026-10-30; [epic-review.md](../epics/E01-foundation/epic-review.md) Round 1 **APPROVE** (F1–F13 unticked, non-blocking).
- **Gaps:** none for requirements covered by E01. Full NFR2 acceptance (usable safety pages at 375 px without horizontal scroll) is proven when instrument pages ship in later epics.

### E02 · 2026-11-24 · GREEN

- **US6** (sign up and wait for approval): met. "Cannot create pages" means "cannot reach the contributor area" until E03 adds pages. Evidence: S02.1 AC1–AC4, AC8–AC10, AC16; S02.2 AC6, AC7 (a rejected account sees "Your sign-up was not approved", never reaches the contributor area, and its email stays taken); S02.1 qa.md run 1 and S02.2 qa.md run 1 PASS; epic C1, C2, C4, C5.
- **US10** (approve or reject sign-ups): met. Evidence: S02.2 AC3–AC8, AC10–AC12; `e2e/tests/sign-up-review.spec.ts` (approve and reject journeys at 1280 px and 375 px); S02.2 qa.md run 1 PASS; epic C3, C4, C6.
- **US14** (make or remove admins): met. Only approved accounts can change role, and the last admin can't be demoted, also when two admins demote each other at once. Evidence: S02.3 AC1–AC8, AC12; `S02.3 AC6` integration tests (deterministic lock test and HTTP race); S02.3 qa.md run 1 PASS; epic C7, C8.
- **NFR4** (security): **partly met**, as planned in epic open question 1. Met: scrypt-hashed passwords (S02.1 AC13); every role check on the server, and a route with no access level refuses everyone (S02.1 AC11); every admin action refuses an anonymous visitor (401) and pending, rejected and approved-contributor accounts (403) over HTTP (S02.2 AC9, S02.3 AC9, including self-promotion); epic C9, C10, C11. Open: the "someone else's draft" tests, because drafts don't exist yet. E03 (pending pages) and E04 (US9) close it.
- **NFR5** (privacy): met. `users` holds only id, name, email, password hash, role, status and timestamps; no cookie for anonymous visitors; one `labsafe_session` cookie (HttpOnly, SameSite=Lax) after login; every request goes to the app's own origin. Evidence: S02.1 AC14 (`accounts-tables.int.test.ts`, `auth.int.test.ts`, `e2e/tests/accounts.spec.ts`); S02.1 qa.md run 1; epic C12.
- **NFR2** (cross-cutting): the new pages (sign-up, login, waiting notice, contributor area, Sign-ups, Accounts, "No access") have no horizontal scrolling at 375 px. `pnpm e2e` 52 passed (26 at 1280 px, 26 at 375 px). Epic C13.
- **NFR6** (cross-cutting): all new text is English (story "UI states" tables, QA runs).
- **M1–M6:** none due in E02. M3 starts in E03.
- **Checks (2026-11-24):** `pnpm verify` pass, `pnpm e2e` 52 passed, docs-check OK; architect Verification **GREEN**; every story review latest round APPROVE; all 14 epic criteria ticked in [epic.md](../epics/E02-accounts-access/epic.md).
- **Known gaps (all minor, left by the user):** S02.1 F2 (a failed logout shows no message), F4 (a failed background refresh of the session replaces the page with an error); S02.2 F2 (`.env.example` has active `BOOTSTRAP_ADMIN_*` lines with an example password), F3 (whoever first signs up with the configured bootstrap email becomes admin on the next start, if no admin exists), F4 (focus lost after a failed approve or reject), QA observation (a rejected account still sees the "Contributor area" link); S02.3 F1 (a concurrent promotion can wrongly refuse a self-demotion; fails safe), B1 (a 403 in the console after removing your own admin role).

### E03 · 2026-11-25 · GREEN

- **US7** (add a new safety page): met. The form covers every §4.1 field in five groups, missing fields are named all at once, and a submitted page is listed as "Pending" in "My submissions" and gets "not found" from the public. The author can also correct their own pending page. "Approved" and "rejected" statuses come with US9 in E04. Evidence: S03.1 AC1–AC4, AC8, AC16, AC19, AC20; S03.2 AC1, AC2, AC7, AC8; `e2e/tests/safety-page.spec.ts` and `safety-page-edit.spec.ts` at 1280 px and 375 px; S03.1 and S03.2 qa.md run 1 PASS; epic C1, C3, C9, C10, C14.
- **R3** (a page cannot be submitted incomplete): met, in the form and on the server, on first submit and on edit. Every ✓ field is required, text of only spaces counts as missing, and "No significant hazards" and "No PPE beyond standard lab attire" must be chosen explicitly and can't be combined with an item. Evidence: S03.1 AC9–AC11, AC13; S03.2 AC3; `submissions.int.test.ts`, `submission-edit.int.test.ts`, `safety-page.test.ts`; epic C4, C5, C13.
- **R4** (fixed lists only): met. Category, hazard types, PPE and GHS pictograms offer exactly the §4.2 lists, and lab rooms come only from the initial data (placeholders, §7 open question). A value outside the lists is refused by the server and by a database CHECK. Evidence: S03.1 AC2, AC13; `safety-page-tables.int.test.ts`; epic C2, C13.
- **R5** (hazard level definitions): met. The three definitions are shown word for word next to the field; training required with Low is refused by the form, the server and the database. Evidence: S03.1 AC1, AC12; epic C1, C6.
- **US6** (cross-cutting, accepted in E02): the part left open is now closed. Pending and rejected accounts are refused photo upload and page submission on the server (403; anonymous 401), and nothing is stored. Evidence: S03.1 AC14; epic C12.
- **NFR4** (security): **still partly met**. Added in E03: the "someone else's draft" tests for pending pages and their photos. An anonymous visitor, a pending account, a rejected account and another approved contributor get the same "not found" as an unknown id when they read the page or its photo, or try to change the page; an admin can read it but not change it. Evidence: S03.1 AC15; S03.2 AC4, AC5; `photos.int.test.ts`, `submission-edit.int.test.ts`; epic C11. Open: someone else's *rejected* page (fix and resubmit, US9), and the refusal tests for the admin actions that E04 (approve, reject, preview) and E05 (delete) add. NFR4 is accepted when E04 delivers both; E05 must keep the delete action in the same tests.
- **NFR5** (cross-cutting): photos are stored with no location (GPS) or other camera metadata. Evidence: S03.1 AC7 (`photos.int.test.ts`); epic C8.
- **NFR2** (cross-cutting): the new-page form, the edit form and "My submissions" have no horizontal scrolling at 375 px; `pnpm e2e` runs the submit and edit journeys at both widths. Epic C16.
- **NFR3** (not accepted until E06): hazard levels are labelled in words and every GHS pictogram shows its name with its symbol on the form (S03.1 AC2).
- **NFR6** (cross-cutting): all new text is English (story "UI states" tables, QA runs).
- **M3** (0 leaks): first measured, for the E03 part: an anonymous visitor gets "not found" for a pending page at `/instruments/<name>`, through the API and at its photo address, also after the page is edited. 0 leaks. Evidence: S03.1 AC19, S03.2 AC7. Search and the assistant don't exist yet (E06, E07); rejected and updated pages come in E04 and E05.
- **M1, M2, M4–M6:** none due in E03.
- **E02 gap fixed:** S02.1 F4 (a failed background refresh of the session replaced the page with an error) is fixed by S03.3: a short network drop keeps the form, everything typed and the name in the header. Evidence: S03.3 AC1–AC3, `e2e/tests/network-drop.spec.ts`; S03.3 qa.md run 1 PASS; epic C15.
- **Checks (2026-11-25):** `pnpm verify` pass, `pnpm e2e` 58 passed (29 at 1280 px, 29 at 375 px), docs-check OK; architect Verification **GREEN**; every story review round 1 APPROVE; all 17 epic criteria ticked in [epic.md](../epics/E03-write-submit-page/epic.md). No requirement changes.
- **Known gaps (all minor):** S03.1 F1 (once a photo is shown, a failed photo change isn't announced on a reachable control, and the error summary's "Photo" link does nothing), F2 (the error summary would skip an error on a hazard's type; the form can't produce one today), B1 (an old submit-failure message stays when a re-uploaded photo also fails); S03.2 notes (the edit page's failure messages say "submit again"; "Edit safety page" shows briefly while loading a page that turns out not to be yours). S03.1 F3 was fixed at `/complete-epic`.
- **Waiting on the user:** S03.3 F1. AC3's wording has the contributor submit a half-filled form offline, which can only show the "fix these fields" summary; the test completes the page first. The behaviour is right and C15 is met; only the wording is wrong. The architect's proposed rewording is in the [epic Verification](../epics/E03-write-submit-page/epic.md#verification). Acceptance criteria are frozen, so it stays unchanged until you approve it.

### E04 · 2026-11-26 · GREEN

- **US11** (one list of pending pages and updates): met. "Pages to review" lists every pending page, the admin's own included, oldest first by the date it was last submitted for review, each with its name, "New", the contributor and the date; "No pages waiting for review." when empty. Every item is "New" because updates don't exist yet: E05 must mark updates "Update" in the same list. Evidence: S04.1 AC1–AC4; `review-queue.int.test.ts`; `e2e/tests/review-queue.spec.ts` at 1280 px and 375 px; S04.1 qa.md run 1 PASS; epic C1.
- **US12** (preview, then approve or reject with a note): met. The preview is the same view as the public page (text compared field by field); a rejection needs a note (only spaces counts as missing); approving publishes at once with the date and the approver. Reviewing twice is refused with "This page has already been reviewed.", and approving a page the author changed after the preview opened is refused with "This page changed since you opened it. Review it again."; nothing changes in either case. An admin may approve their own page (§7). The live version next to an update has nothing to show until updates exist: E05 must add it. Evidence: S04.1 AC4–AC6; S04.2 AC1, AC5, AC8, AC9, AC13, AC14; S04.3 AC1, AC2; `review-approve.int.test.ts`, `review-reject.int.test.ts`; `e2e/tests/publish.spec.ts`, `review-journey.spec.ts`; S04.2 and S04.3 qa.md run 1 PASS; epic C2, C3, C6, C13–C15.
- **US3** (open a safety page): met. Anyone opens an approved page at `/instruments/<name>` with no login and sees every §4.1 field that has a value, including "Last approved <date> by <admin's name>", and no contributor name or email. At 375 × 812, on a page with 4 hazards and 4 protective equipment items, the hazard level, training, hazard names, protective equipment names and emergency number are visible without scrolling (epic open question 7: names, not notes, for up to 4 + 4 items). Evidence: S04.2 AC4, AC6, AC7, AC12; `public-page.int.test.ts`; `e2e/tests/publish.spec.ts` (S04.2 AC7 first-screen test); epic C8, C9.
- **US4** (the four guideline sections): met. Before use, Safe operation, Do NOT, Emergency & first aid, always in that order, on the public page and in the preview; the Emergency section starts with the phone number and lists the six equipment items with their location or "Not applicable". Evidence: S04.1 AC5; S04.2 AC4, AC5; epic C2, C8.
- **US9** (see my submissions' status): met. "My submissions" shows each of the person's own pages as Pending, Approved (linked to the public page, no longer editable) or Rejected with the admin's note word for word; a rejected page opens as "Fix safety page" with the note above the form and can be resubmitted under the same R3, R4 and R5 checks, after which it is pending again with no note and counts from its resubmission date. Updates don't exist yet: E05 must list them in "My submissions" with the same three statuses. Evidence: S04.2 AC10; S04.3 AC4–AC7, AC10; `rejected-pages.int.test.ts`; `e2e/tests/review-journey.spec.ts`; S04.3 qa.md run 1 PASS; epic C4–C6.
- **NFR4** (security): **met**, as planned in the E02 and E03 entries. Added in E04: every new admin action (review list, preview, approve, reject) refuses an anonymous visitor (401) and a pending account, a rejected account and an approved contributor, also the page's own author (403), with nothing changed and no page content returned; someone else's *rejected* page and its photo answer "not found" to an anonymous visitor, a pending account, a rejected account and every other approved contributor, and an admin can read it but not change or resubmit it; an approved page can't be changed through "My submissions". Evidence: S04.1 AC7, AC8; S04.2 AC11; S04.3 AC3, AC8; `review-queue.int.test.ts`, `review-approve.int.test.ts`, `review-reject.int.test.ts`, `rejected-pages.int.test.ts`; epic C10–C13. **E05 must add delete (US13) to the same refusal tests**, and E05's "Suggest an update" must keep "contributors edit only their own drafts".
- **R1** (nothing published without admin approval): **met for pending and rejected pages; still partly met.** Only an approval makes a page public; a pending or rejected page, its photo, a replaced photo and a photo never submitted all answer "not found" to an anonymous visitor in the browser and through the server, also after the page is approved. Open: "text that exists only in a pending update" (E05), search (E06) and the assistant (E07). R1 is accepted when those three epics have each shown 0 leaks for their part. Evidence: S04.2 AC12; S04.3 AC9; `public-page.int.test.ts`, `rejected-pages.int.test.ts`; `e2e/tests/publish.spec.ts` (S04.2 AC12), `review-journey.spec.ts`; epic C7.
- **M3** (0 leaks): measured for the E04 part: an anonymous visitor tried the page address, the API and the photo address of a pending page, a rejected page and a resubmitted page, and the replaced photo after approval. 0 leaks. Evidence: as R1. Pending updates (E05), search (E06) and the assistant (E07) remain.
- **NFR3** (not accepted until E06): the hazard level is a word with an icon, never colour alone, and every GHS pictogram shows its name with its symbol on the public page (epic C8). A photo error is now announced on the photo control a keyboard user reaches (S04.4 AC1, AC2).
- **NFR2** (cross-cutting): "Pages to review", the preview, the fix form, "My submissions" and the public page have no horizontal scrolling at 375 px; `pnpm e2e` runs the C2–C8 journey at both widths. Epic C19.
- **NFR5** (cross-cutting): the public page carries no contributor, no email, no note and no version; it names only the approving admin (epic open question 4). Evidence: `public-page.int.test.ts` (S04.2 AC4).
- **NFR6** (cross-cutting): all new text is English (story "UI states" tables, QA runs).
- **M1, M2, M4–M6:** none due in E04.
- **E03 gaps fixed:** S03.1 F1 (photo errors on a reachable control; the summary's "Photo" link moves focus), S03.1 B1 (the old submit-failure message clears) and the S03.2 note (the failure messages say "try again", no longer "submit again"). Evidence: S04.4 AC1–AC4; S04.4 qa.md run 1 PASS; epic C16–C18.
- **Checks (2026-11-26):** `pnpm verify` pass (shared 181, API unit 139, web 377, API integration 406), `pnpm e2e` 72 passed (36 at 1280 px, 36 at 375 px), docs-check OK; architect Verification **GREEN**; every story review round 1 APPROVE; all 20 epic criteria ticked in [epic.md](../epics/E04-review-publish/epic.md). No requirement changes. Migration `1795653173748-AddReviewAndPublishing` approved by the user and run on the development database.
- **Known gaps (all minor):** S04.1 F1 (an unused label helper), F2 (the e2e photo check also passes on a broken image), B1 (an unknown preview id shows "Loading…" for about 1 s); S04.2 F1 (an out-of-date code comment), F3 (if "Reload the page" itself fails, the old preview stays with no message); S04.3 F1 (a rejection that arrives while the author has the edit form open stays hidden, and saving resubmits and clears the note unseen), B1 (an old confirmation on `/contribute` survives a reload); S04.4 F1 (focus leaves "Change photo" during an upload), F2 (a photo message can be announced twice). S04.2 F2 and S04.3 F2 were fixed at `/complete-epic`.
- **Waiting on the user:** S03.1 AC17 still quotes the two old texts ("…check your connection and submit again." and "…then submit again here."), which E04 C18 replaced with "try again". The app and its tests follow C18; the AC is frozen, so it stays as it is unless you approve updating its two texts to the C18 wording. S03.3 F1 (the AC3 wording, from E03) is still waiting too.

### E05 · 2026-12-09 · GREEN

- **US8** (suggest an update): met, as changed on 2026-11-26. Only the page's author (the account that submitted its first version) gets "Suggest an update", on their published row in "My submissions". It opens the form filled in with every live field and the photo, under the same R3, R4 and R5 checks. Students keep the old text, photo and "Last approved" line until approval, then see the new version with today's date and the approving admin. A rename renames the original page at the same address, and no second page exists. Everyone else is refused on the server: anonymous 401, pending and rejected 403, another contributor and an admin who didn't post the page 403. Evidence: S05.1 AC1–AC4, AC7, AC8, AC10, AC11; S05.2 AC7, AC8, AC11; `suggest-update.int.test.ts`, `update-review.int.test.ts`; `e2e/tests/suggest-update.spec.ts`, `update-journey.spec.ts` at 1280 px and 375 px; S05.1 and S05.2 qa.md run 1 PASS; epic C1, C2, C5, C10, C11.
- **R6** (at most one pending update per page): met, as changed on 2026-11-26. "Suggest an update" opens the author's pending update (or the fix form of a rejected one) instead of a new copy. The author can keep changing it, and an admin who opens it sees the latest version; an admin with an older preview is refused with "This page changed since you opened it. Review it again." A second update is refused with "An update is awaiting review." and nothing is stored; of two at the same moment exactly one is accepted. Evidence: S05.1 AC5, AC6; S05.2 AC4; epic C4, C5.
- **US13** (delete a page): met, as changed on 2026-11-26, for everything that exists today. Only an approved admin deletes, only a published page, after a confirmation naming it, from the public page, from their own published row in "My submissions" and from a deletion request. Afterwards the address, the API and the photo of every version answer "not found" to everyone, and the page, its update and its request leave "Pages to review" and "My submissions"; a pending update of it can no longer be previewed, approved, rejected, changed or resubmitted. The contributor author can request deletion: the page stays public and unchanged, the request is listed in "Pages to review", and an admin deletes the page or rejects the request with a note. Every non-admin is refused delete (anonymous 401; pending, rejected, a contributor and the page's own author 403). "Gone from search", "the assistant no longer uses it" and "Delete page" in each search result row are vacuous until search and the assistant exist: **E06 and E07 must prove them** against a deleted page. Evidence: S05.3 AC1–AC9; S05.4 AC1–AC11; `delete-page.int.test.ts`, `request-deletion.int.test.ts`, `admin-deletion-requests.int.test.ts`; `e2e/tests/delete-page.spec.ts`, `deletion-request.spec.ts` at 1280 px and 375 px; S05.3 and S05.4 qa.md run 1 PASS; epic C12–C15.
- **US11** (one list), **US12** (preview with the live version) and **US9** (my submissions' status): stay met, now for the new parts too. Updates are marked "Update" and deletion requests "Deletion request" in the same oldest-first list (S05.2 AC1, S05.4 AC3); the update's preview can show the live version next to it, also at 375 px (S05.2 AC2, AC11); "My submissions" lists updates as Pending, Approved or Rejected with the note and fix-and-resubmit, and deletion requests as "Deletion requested" or "Deletion request rejected" with the note; an approved deletion leaves the list with its page (S05.2 AC3, AC4; S05.4 AC1, AC5, AC6). Epic C6–C8, C14, C15.
- **NFR4** (security): stays met, now for the new parts. Suggesting an update and requesting deletion refuse everyone who didn't post the page; delete and every admin action on updates and deletion requests refuse every non-admin, also the page's author; someone else's pending or rejected update and its photo answer "not found" to an anonymous visitor, a pending account, a rejected account and another contributor, and an admin can read but not change it. Evidence: S05.1 AC7, AC9; S05.2 AC6, AC9; S05.3 AC1, AC6; S05.4 AC7, AC8; epic C16, C17.
- **R1** (nothing published without approval): **still partly met, not counted.** The E05 part is proven: text and a photo that exist only in a pending or rejected update never reach the public page, its API answer or a public photo address; the replaced photo is "not found" after approval; a page with a deletion request answers byte for byte the same; a deleted page is "not found" everywhere. Open: search (E06) and the assistant (E07), which must test against a pending update of a live page and a deleted page. Evidence: S05.1 AC8; S05.2 AC6, AC7; S05.3 AC4; S05.4 AC2; epic C3, C10, C12.
- **M3** (0 leaks): measured for the E05 part, 0 leaks (evidence as R1). Search and the assistant remain.
- **NFR2** (cross-cutting): "My submissions" with its row actions, the suggest form, the update preview with the live version, the deletion request page and both confirmations have no sideways scrolling at 375 px; `pnpm e2e` runs the update, delete and deletion-request journeys at both widths. Epic C20.
- **NFR5** (cross-cutting): the public page carries no sign of a pending update or deletion request (S05.1 AC8, S05.4 AC2).
- **NFR6** (cross-cutting): all new text is English (story "UI states" tables, QA runs).
- **M1, M2, M4–M6:** none due in E05.
- **E04 gaps fixed or closed:** S04.2 F3 fixed (a failed "Reload the page" now says so, with "Try again"; S05.2 AC10, epic C18); S04.1 F2 fixed (photo checks fail on a broken image; S05.1 F1, epic C19); S04.3 F1 closed as intended behaviour by the user's decision that a save always goes to the admin (epic open question 9, C9).
- **Checks (2026-12-09):** `pnpm verify` pass (shared 214, API unit 141, web 508, API integration 546), `pnpm e2e` 92 passed (46 at 1280 px, 46 at 375 px), docs-check OK; architect Verification **GREEN**; story reviews APPROVE (S05.1 and S05.4 after one major finding each, fixed); all 21 epic criteria ticked in [epic.md](../epics/E05-updates-deletion/epic.md). Migrations `1795702553949-AddOneOpenUpdateIndex` and `1795722427001-CreateDeletionRequests` approved by the user and run on the development database.
- **Known gaps (all minor):** S05.1 F2 (no test that the public page has no "Suggest an update"); S05.2 F1 (the admin preview doesn't refresh on reconnect; the admin presses Retry); S05.3 F1 (a delete racing a hand-written save that reuses the deleted page's photo can give one 500; data stays whole), B1 (a harmless console 404 after deleting), B2 (Escape closes the delete confirmation only while focus is inside it); S05.4 F2 (a stale code comment on `Instrument.publishedRevision`). S05.1 F3 and S05.3 F2 were fixed at `/complete-epic`.
- **Waiting on the user:** the E05 readings still marked open in the [epic's open questions](../epics/E05-updates-deletion/epic.md#open-questions): 1 (should admins also suggest updates to any page?), 2 (a renamed page keeps its address), 4 (a deleted page's entries leave "My submissions" with no explanation), 6 (is a separate admin list of all published pages wanted?) and 12 (may other contributors request deletion?). The app follows the chosen option in each. S03.1 AC17 and S03.3 F1 are still waiting too.

### E06 · 2026-12-23 · GREEN

- **US1** (search instruments by name): met. Anyone, with no login, searches at `/` by name, manufacturer or model, ignoring case; `%`, `_` and `\` are matched as typed. Each result shows the name as a link, the photo, the room and the hazard level as a word with its icon, with the count ("12 safety pages"); "No safety pages match your search." when nothing matches, "No safety pages yet." when nothing is published. With nothing typed, every published page is listed A–Z (epic open question 1). Loading, failure with "Retry", and going back to the same search are handled. Evidence: S06.1 AC1–AC6, AC11–AC13; `search.int.test.ts`; `e2e/tests/search.spec.ts` at 1280 px and 375 px; S06.1 qa.md run 1 PASS; epic C1, C2, C5.
- **US2** (filter by category, lab room, hazard type, PPE and hazard level): met. Five filters behind a "Filters (n)" button at every width, each offering exactly its §4.2 list, the seeded rooms or Low / Medium / High, several values per filter (a page matches any of them; epic open question 3). Filters combine with each other and with the text, the button counts active filters, and one click on "Clear all" clears every filter and keeps the text. A value outside the lists, alone or next to valid ones, is refused by the server with nothing returned. Evidence: S06.2 AC1–AC4, AC6–AC8; `search-filters.int.test.ts`; `e2e/tests/search-filters.spec.ts` at both widths; S06.2 qa.md run 1 PASS; epic C1, C3, C4.
- **NFR1** (speed), **M1** and **M2**: met. `pnpm e2e` seeds at least 50 published pages with photos and runs 20 timed searches per width, each opening the correct top result, and fails over the limits. Today (2026-12-23), p95: desktop M2 297 ms, M1 611 ms; 375 px M2 158 ms, M1 379 ms (targets 1000 ms and 3000 ms). The build run on 2026-12-14 gave desktop 356 / 613 ms and 375 px 115 / 324 ms. Evidence: S06.4 AC1–AC4 (`e2e/tests/search-speed.spec.ts`, test `S06.4 AC3 AC4`; `search-seed.setup.ts`); S06.4 qa.md run 1 PASS; epic C11. M1 and M2 are measured again at release (E08).
- **NFR3** (accessibility) and **M5**: met. Lighthouse mobile accessibility, run by hand against `pnpm qa:serve`: **100** on `/` with results and the filters open, **100** on a safety page with hazards, protective equipment and GHS pictograms (target ≥ 90). Search, filters, opening a result and deleting from a row work with the keyboard alone with visible focus; the result count is announced after each search and filter change without moving focus; hazard levels are a word with an icon; every photo's alt text is "Photo of <name>" and every pictogram's its name. The E04 and E05 accessibility gaps S04.4 F1, S04.4 F2 and S05.3 B2 are fixed. Accepted without S02.2 F4 and S03.1 F2, by the user's decision (epic open question 9); they stay known gaps. Evidence: S06.1 AC12; S06.2 AC7; S06.3 AC6, AC7; S06.5 AC1–AC5; `e2e/tests/accessibility.spec.ts`; S06.5 qa.md run 1 PASS; epic C12–C16.
- **NFR2** (mobile): the final check is done and it stays met. An automated test visits every screen of the app at 375 px, signed out, as a contributor and as an admin, with no sideways scrolling; with the filters closed, the search box and the first result are visible without scrolling. Evidence: S06.5 AC7 (`e2e/tests/every-screen-375.spec.ts`); S06.1 AC13, S06.2 AC8, S06.3 AC7; epic C18.
- **US13** (delete a page): stays met; the E06 part E05 left open is proven. A deleted page is not found by its name, any filter or the full list, for anyone, through the server and in the browser; an approved admin has "Delete page" in each result row with the E05 confirmation, and nobody else sees it (the server refuses them as in E05). The search page with nothing typed is the list of all published pages, which answers E05 open question 6 with no new screen. Open: "the assistant no longer uses it", which **E07 must prove** against a deleted page. Evidence: S06.1 AC10; S06.2 AC5; S06.3 AC1–AC5, AC7; `e2e/tests/search-delete.spec.ts` at both widths; S06.3 qa.md run 1 PASS; epic C9, C10.
- **R1** (nothing published without approval): **still partly met, not counted.** The search part is proven: a pending or rejected new page is never found by text or by any filter; while an update of a live page is pending, and after it is rejected, its new name, manufacturer, category, hazard level and photo never appear, and the row shows the live values, for an anonymous visitor, the author and an admin alike; after approval only the new values find it; a page with a deletion request is found unchanged; a deleted page is found by nothing. Open: the assistant (E07), which must test against a pending update of a live page and a deleted page. Evidence: S06.1 AC7–AC10; S06.2 AC5; `search-leaks.int.test.ts`, `search-filters.int.test.ts`; `e2e/tests/search.spec.ts`, `search-filters.spec.ts`, `search-delete.spec.ts`; epic C6–C9.
- **M3** (0 leaks): measured for the E06 part, 0 leaks (evidence as R1). Only the assistant remains, then the release check (E08).
- **US8** (cross-cutting): a browser test now proves that only the page's author sees "Suggest an update" on a published page, not an anonymous visitor, another contributor or an admin (S06.5 AC6, epic C17; closes S05.1 F2).
- **NFR4** (cross-cutting): stays met. Deleting from a search row uses E05's admin-only route unchanged; the search endpoint is public and reads no caller, so everyone gets the same results.
- **NFR6** (cross-cutting): all new text is English (story "UI states" tables, QA runs).
- **M4, M6:** none due in E06.
- **Earlier gaps fixed:** S04.4 F1 (focus stays on "Change photo" during an upload and its refusal; C14), S04.4 F2 (a missing photo is announced once; C15), S05.3 B2 (Escape closes the delete and request-deletion confirmations even after focus left them; C16), S05.1 F2 (the missing test; C17).
- **Checks (2026-12-23):** `pnpm verify` pass on the second run (shared 237, API unit 145, web 579, API integration 596; the first run failed only on Vitest workers timing out while starting on a busy machine, with no failing test), `pnpm e2e` 121 passed, docs-check OK (183 docs); architect Verification **GREEN**; every story review round 1 APPROVE with no findings; every story's browser test run 1 PASS with no bugs; all 19 epic criteria ticked in [epic.md](../epics/E06-search-filters/epic.md). No migration. No requirement changes.
- **Known gaps:** none from E06. Still open from earlier epics: S02.2 F4 and S03.1 F2 (kept by the user's decision, epic open question 9), S05.2 F1, S05.3 F1, S05.3 B1, S05.4 F2 and the older minor ones listed in the [brief](../BRIEF.md).
- **Waiting on the user:** E05 open questions 1 (should admins also suggest updates to any page?), 2 (a renamed page keeps its address), 4 (a deleted page's entries leave "My submissions" with no explanation) and 12 (may other contributors request deletion?); E05 open question 6 is answered by E06. S03.1 AC17 and S03.3 F1 are still waiting too.

### E07 · 2027-01-01 · GREEN (C15 and M6 waived by the user)

- **Verdict.** Every requirement E07 covers is met. One epic criterion, C15 (the M6 run meets its targets), is not met. By the epic's own open question 10 that would make the epic RED. The user decided on 2026-12-29 not to rerun the eval ("I think we can ignore this eval"), so the epic is accepted GREEN with C15 waived and M6 carried to the release. This is a waiver of a measurement. No defect in the assistant was found.
- **US5** (ask the AI assistant): met. Anyone, with no login, opens "Ask the assistant" from the header on every screen and asks one question at a time (500 characters at most; "Type a question." for an empty one). The answer is plain text, comes only from the live versions of published pages, and links by name only to pages the assistant read for that question. A page it names without reading, a pending, a deleted or an unknown page gets no link. A question no page covers gets "I don't know. None of the approved safety pages answers this question." Every answer and every "I don't know" shows "Always check the safety page and ask the responsible person." The real model (Groq, `openai/gpt-oss-120b`) answered the gloves question for "Hot plate stirrer Rhine" with heat-resistant gloves, the link and the note, at 1280 px and 375 px. Evidence: S07.1 AC1–AC13; S07.4 AC1–AC5; `assistant.int.test.ts`, `assistant-tools.int.test.ts`, `assistant-provider.int.test.ts`; `e2e/tests/assistant*.spec.ts` at both widths; S07.1 qa.md run 1 PASS, S07.4 qa.md run 2 (C2 rows); epic C1–C4, C12, C16.
- **R2** (one shared hourly AI message limit): met. There is one count for the whole site, configurable with `AI_HOURLY_LIMIT` (100 when not set; a bad value stops the start-up). Every question sent to the model counts, whatever the reply. A refused, empty or over-long question doesn't count. Once the limit is reached, every question gets "The assistant is busy. Try again later." until the next clock hour. With one question left, of two sent at the same moment exactly one reaches the model. A provider failure, its own rate limit or a reply slower than 15 s gives the same message, and search and the safety pages keep working. Evidence: S07.3 AC1–AC8 (AC1 also by hand with a limit of 2 and two browsers); `assistant-limit.int.test.ts`; `e2e/tests/assistant-busy.spec.ts`; S07.3 qa.md run 1 PASS; epic C9–C11.
- **R1** (nothing published without admin approval): **met**, as planned in the E04–E06 entries. The assistant part is proven. Through the server, for an anonymous visitor, a pending and a rejected account, the author and an admin alike: a pending and a rejected new page are never found, read or linked. The new name, a protective equipment item and the Do NOT text of a pending or a rejected update of a live page are in no reply and in nothing the model is given, and any link goes to the live page. After approval only the new version is used. A page with a deletion request answers unchanged. A deleted page is never found, read or linked. The browser test checks the pending update and the deleted page. Together with E04 (page, API and photo), E05 (updates) and E06 (search), every route in R1 is covered. Evidence: S07.2 AC1–AC8; `assistant-leaks.int.test.ts`; `e2e/tests/assistant-leaks.spec.ts`; S07.2 qa.md run 1 PASS; epic C5–C8.
- **M3** (0 leaks): measured for the E07 part, 0 leaks (evidence as R1). It was 0 leaks in E03, E04, E05, E06 and E07. The final check on the deployed link is in E08.
- **US13** (delete a page): stays met. The last open part is proven: after an admin deletes a page, the assistant can no longer find, read or link it, for anyone, and a question it answered before no longer links to it. Evidence: S07.2 AC7, AC8; epic C8. Every part of US13 is now proven.
- **M6** (assistant grounded in approved pages): **not measured in full; carried to the release (E08).** `pnpm eval:assistant` asks 20 fixed questions against fixed seeded data and fails on a missed target. The one counted run (S07.4 qa.md run 2, 2026-12-28) scored answerable **15/15** (target ≥ 14), unanswerable **2/5** (target 5) and **0** links to pages that aren't approved (target 0). Questions 18–20 got "busy" because the free Groq key's limit of 100 requests a day ran out, so they never reached the model. All 17 questions that did reach it passed. So the real model was not measured on the pending update, the rejected update and the deleted page. The pending and rejected new pages were measured. For those three cases, leaks are ruled out by R1's tests, because the model is never given that content. What was not measured is whether the real model answers "I don't know" to them. S07.4 B2 is a known gap by the user's decision.
- **NFR3** (cross-cutting): stays met. Lighthouse mobile accessibility on `/assistant` is 100 on load and 100 with an answer shown. The screen works with the keyboard alone with visible focus. The reply is announced through a polite live region without moving focus. Evidence: S07.1 AC12; S07.1 qa.md run 1; epic C13.
- **NFR5** (cross-cutting): stays met. No question or answer text is stored anywhere in the database or the server log. `assistant_usage` holds only the hour and its count. An anonymous visitor gets no cookie from the assistant screen. The screen says "Your question is sent to an external AI service. Don't include personal details." Evidence: S07.1 AC11; S07.3 AC8; epic C14.
- **NFR4** (cross-cutting): stays met. The assistant route is public and reads no caller: five roles get identical bodies. A POST from another origin, or one that isn't JSON, is refused. Evidence: S07.1 AC10.
- **NFR2** (cross-cutting): the assistant screen has no sideways scrolling at 375 px in every state, and the 375 px every-screen test includes it with an answer shown. Evidence: S07.1 AC13; epic C1, C16.
- **NFR6** (cross-cutting): all new text and every reply are English (story "UI states" tables, QA runs).
- **M1, M2, M4, M5:** not due in E07 (M1, M2 and M5 were met in E06; all four are measured again or first at release).
- **Checks (2027-01-01):** `pnpm verify` exit 0 (shared 254, API unit 280, web 631, integration 665), `pnpm e2e` 177 passed, 1 skipped (the desktop run of the mobile-only every-screen test), docs-check OK. No automated test needs an AI key or the network. Architect Verification **GREEN** (2027-01-01, after the `.env.example` key was blanked). Every story review round 1 APPROVE. Browser tests: S07.1–S07.3 run 1 PASS; S07.4 run 1 FAIL (B1, fixed), run 2 FAIL only on B2 (kept by the user). C1–C14 and C16 ticked, C15 not, in [epic.md](../epics/E07-ai-assistant/epic.md). Migration `1798075035491-CreateAssistantUsage` approved by the user and run on the development database on 2026-12-26. No requirement changes.
- **Security incident, closed in the repository:** on 2027-01-01 the architect found a real Groq key in `.env.example` (added 2026-12-28, never committed). The main session emptied it, and no file now holds a Groq-form key. **The user must revoke that key at Groq**, because it was on disk in a tracked file.
- **Known gaps:** S07.4 B2 (M6 not measured in full; above); S07.2 F1 (a flaky E04 unit test, `ReviewSubmissionPage.test.tsx:263`, that makes `pnpm verify` fail now and then); S07.4 F1 (the eval says "did not answer within 30 s" when the test copy fails at start-up); the free Groq key allows about 25–33 assistant questions a day for all users together, a risk for the E08 demo. S07.3 F1 and S07.4 F2 were fixed at `/complete-epic` (document updates).
- **Waiting on the user:** wording of three frozen criteria. The app and its tests are right; only the wording lags. S07.2 AC1's sub-bullet should say "every system prompt and tool result given to the model". S07.2 AC5 should note that the page's address keeps its first name (E04-D3). S07.4 AC7 should say an answerable question also fails when it links a page that isn't published. Still waiting from earlier epics: E05 open questions 1, 2, 4 and 12; S03.1 AC17; S03.3 F1.

## 9. Changes

- 2026-11-26 · E05 `/design-epic` revision · **approved by the user**, who asked to "update requirements". Their words: "1- Only contributor who posted can suggest an update 2- We rename the original page 3- Only published page can be deleted by admin. If contrinutor delete, request goes to admin 4- These controls should be visible with each preview for published guideline. Like a button to delete only for admins in each row […] 7- Lets simplify this. When author submit a form, admin gets a new request with updates. General feedback on R6: Contributor should be able to update page while request is pending and Admin will see updated request whenever they open the request."
  - **US8:** only the page's author can suggest an update; a rename renames the original page.
  - **R6:** the author can keep changing a pending update, and the admin sees the latest version. It was "others see 'an update is awaiting review' and cannot start another one".
  - **US13:** only published pages can be deleted, only by admins, from the page or its row in any list. A contributor author can request deletion, which goes to the admins' list.
  - **US11** and **US9** add deletion requests. **NFR4** adds updates and deletion requests only for one's own pages.
  - Two deliberate differences from the brief were added to §7.
  - Before and after wording, and the product-manager's readings still waiting for the user's confirmation (admins updating any page, the address after a rename, which rows, who may request deletion), are in [E05 epic.md](../epics/E05-updates-deletion/epic.md#requirement-changes) "Requirement changes" and open questions 1, 2, 6 and 12.
  - US9, US11 and NFR4 stay accepted from E04 for their earlier parts. E05 must prove the new parts.
- 2026-12-09 · E05 `/complete-epic` · acceptance-log entry E05 (GREEN) added. The wording of US8, US9, US11, US13, R6 and NFR4 in §4.3 was checked against the "After" column of the [E05 requirement changes](../epics/E05-updates-deletion/epic.md#requirement-changes) and already matches; no further wording change. US8, US13 and R6 are accepted; US9, US11, US12 and NFR4 are proven for their new parts.
- 2026-12-23 · E06 `/complete-epic` · acceptance-log entry E06 (GREEN) added. E06 had no requirement changes; §4 is unchanged. US1, US2, NFR1 and NFR3 are accepted; M1, M2 and M5 are met; NFR2 had its final check; the search parts of R1, M3 and US13 are proven, and R1 stays partly met until E07.
- 2027-01-01 · E07 `/complete-epic` · acceptance-log entry E07 (GREEN, C15 and M6 waived by the user) added. E07 had no requirement changes; §4 is unchanged. US5, R2 and R1 are accepted, so all 26 MUST requirements are now accepted. The assistant part of US13 and M3 is proven. M6 was measured only in part (15/15, 2/5 with 3 questions not asked, 0) and is carried to the release checks (E08). The user's proposed "Look and feel" epic (see [brief](../BRIEF.md)) is **not** recorded as a requirement change yet; it waits for the user's confirmation.
