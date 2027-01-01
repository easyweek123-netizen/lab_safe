---
status: approved
updated: 2027-01-01
---

# LabSafe design doc

Implements [PRD](../prd/PRD.md). Every section traces to PRD requirement IDs; nothing speculative.

## 1. Architecture

There is one deployable unit: a NestJS server that serves the API under `/api` and the built React app for every other path. It talks to PostgreSQL and, for the assistant only, to an LLM provider.

```mermaid
flowchart LR
  browser[Browser<br/>React SPA] -->|HTTPS, same origin| api[NestJS server<br/>/api + static web build]
  api --> db[(PostgreSQL<br/>data + photos)]
  api -->|assistant only| llm[LLM provider<br/>gpt-oss-120b on Groq]
```

| Environment | Web / API | Database | LLM |
| --- | --- | --- | --- |
| Development | Vite :5173 (proxies `/api`) and Nest :3000 | Docker `postgres:15`, port 5442 | fake by default, Groq optional |
| Test (`pnpm e2e`, `pnpm qa:serve`) | built app on :4100 | `labsafe_test`, port 5443 (tmpfs) | fake; the real model only on `pnpm qa:serve:ai` and `pnpm eval:assistant` (E07-D6) |
| Production (demo link) | Render free web service (Docker) | Neon free Postgres | Groq free tier |

## 2. Repo layout and layers

A pnpm workspace:

```
apps/api/         NestJS server
  src/modules/    auth · users · instruments (entities since E03; public reading since E04; search since E06) · submissions · review · photos · assistant · meta
  src/common/     config, error filter, guards, Zod pipe
  src/db/         data source, migrations, seeds
  test/           backend integration tests (against labsafe_test)
apps/web/         React app (Vite)
  src/pages/      one folder per route
  src/components/ shared UI, including SafetyPageView
  src/api/        typed client built on the shared schemas
packages/shared/  Zod schemas (the API contract), fixed lists, error codes
e2e/              Playwright tests, the test seeds (search since E06, assistant since E07), qa-serve.ts and the real-model scripts (eval-assistant.ts, check-real-ai.ts, since E07)
docker-compose.yml · Dockerfile · .env.example
```

**Layer rules (API):** a controller (HTTP only: parse with a shared Zod schema, call the service, return its result) → a service (business rules, transactions) → TypeORM repositories. Controllers never touch repositories. Every public read of page content goes through one `PublishedInstrumentsQuery` (invariant I1).

**Layer rules (web):** a page component → a hook in `src/api` (TanStack Query) → `fetch`. The admin preview (US12) and the public page (US3, US4) render the same `SafetyPageView` component, so the preview really is what students will see.

The epic that sets up the code writes the detailed rules into `apps/api/CLAUDE.md` and `apps/web/CLAUDE.md`.

## 3. Domain model and invariants

**The key idea in one sentence:** an *instrument* is just an identity (its URL slug). Every version of its safety page is a separate *revision*, and the instrument points at the one revision students may see.

```
 INSTRUMENT "rotary-evaporator"
 └─ published_revision_id ──────────► REVISION 3  (APPROVED)   ◄── what students see
    REVISION 1  (APPROVED, older)
    REVISION 2  (REJECTED, with the admin's note)
    REVISION 4  (PENDING update)      ◄── only the page's author and admins see this
```

```mermaid
erDiagram
  users ||--o{ sessions : "logs in with"
  users ||--o{ instrument_revisions : "submits"
  instruments ||--o{ instrument_revisions : "has versions"
  instruments |o--o| instrument_revisions : "points to published version"
  instrument_revisions ||--o{ revision_hazards : "lists hazards"
  instrument_revisions ||--o{ revision_protective_equipment : "lists protective equipment"
  instrument_revisions }o--|| photos : "shows"
  instrument_revisions }o--|| lab_rooms : "is located in"
  instruments ||--o| deletion_requests : "may have one"
  users ||--o{ deletion_requests : "requests"

  users {
    uuid id PK
    text email UK "case-insensitive"
    text name
    text password_hash
    text role "CONTRIBUTOR or ADMIN"
    text status "PENDING, APPROVED or REJECTED"
  }
  sessions {
    uuid id PK
    text token_hash UK
    uuid user_id FK
    timestamptz expires_at
  }
  instruments {
    uuid id PK
    text slug UK "set at first approval (E04), then never changes"
    uuid published_revision_id FK "empty until first approval"
    uuid created_by FK "the page's author (E05-D3)"
  }
  instrument_revisions {
    uuid id PK
    uuid instrument_id FK
    text kind "NEW or UPDATE"
    text status "PENDING, APPROVED or REJECTED"
    uuid submitted_by FK
    uuid reviewed_by FK
    timestamptz reviewed_at
    text review_note "REJECTED only"
    int version "plus 1 on every author save (E04-D2)"
    text name
    text category
    uuid lab_room_id FK
    text hazard_level "LOW, MEDIUM or HIGH"
    boolean training_required
    text before_use
    text safe_operation
    text do_not
    text emergency
    uuid photo_id FK
  }
  revision_hazards {
    uuid revision_id PK
    text hazard_type PK
    text note
  }
  revision_protective_equipment {
    uuid revision_id PK
    text equipment_item PK
    text note
  }
  photos {
    uuid id PK
    uuid owner_id FK
    text content_type
    bytea bytes
  }
  deletion_requests {
    uuid id PK
    uuid instrument_id FK, UK "ON DELETE CASCADE"
    uuid requested_by FK
    timestamptz requested_at
    text status "PENDING or REJECTED"
    uuid reviewed_by FK
    timestamptz reviewed_at
    text review_note "REJECTED only"
  }
  lab_rooms {
    uuid id PK
    text code UK
    text name
  }
  assistant_usage {
    timestamptz hour_bucket PK
    int message_count
    timestamptz created_at
    timestamptz updated_at
  }
```

*(The diagram shows the main columns of `instrument_revisions`; the full list is below.)*

**Tables in plain words** (every `id` is a UUID; every time is a timestamp with time zone):

| Table | What one row is | Columns |
| --- | --- | --- |
| `users` | One account | email (unique, case-insensitive), name, password_hash, role, status |
| `sessions` | One logged-in browser | token_hash (unique), user_id, expires_at |
| `lab_rooms` | One room of the lab | code, name. Filled in by a migration with placeholder rooms (PRD §7) |
| `instruments` | One instrument's identity | slug (empty until the first approval, then never changes; lowercase with hyphens, unique, `-2`, `-3` … for a taken name; E03-D3, E04-D3), published_revision_id (set together with slug), created_by (the page's author, the only account that may suggest an update or request deletion; E05-D3). No `deleted_at`: a deleted page's rows are removed (E05-D1) |
| `instrument_revisions` | One version of a safety page | *Workflow:* instrument_id, kind, status, submitted_by, submitted_at, reviewed_by, reviewed_at, review_note (only on a REJECTED revision), version (the admin approves the version they saw; E04-D2). *Content:* every field from PRD §4.1, listed in the next table |
| `revision_hazards` | One hazard on one version | revision_id, hazard_type, note |
| `revision_protective_equipment` | One protective-equipment item on one version | revision_id, equipment_item, note |
| `deletion_requests` | The author's request to delete one published page (E05-D4) | instrument_id (unique; the row goes with its instrument, `ON DELETE CASCADE`), requested_by, requested_at, status (PENDING or REJECTED), reviewed_by, reviewed_at, review_note (only on a REJECTED request), created_at, updated_at. One row per page, reused when the author asks again |
| `photos` | One uploaded photo | owner_id, content_type, bytes (the re-encoded image), width, height |
| `assistant_usage` | The assistant message count for one hour (E07) | hour_bucket (the UTC hour start, the primary key: no `id`, an exception to the UUID rule), message_count (CHECK ≥ 1), created_at, updated_at. Only the count is kept; no question or answer is stored (NFR5) |

**Content columns of `instrument_revisions`, with their PRD field:**

| Column | PRD §4.1 field | Notes |
| --- | --- | --- |
| name, manufacturer, model, description | Identity | |
| category, lab_room_id | Category, lab room | Category from the fixed list; room via a foreign key |
| responsible_name, responsible_contact | Responsible person | |
| hazard_level | Hazard level | LOW, MEDIUM or HIGH |
| training_required, training_given_by | Training required before first use | Yes/no, and who gives it |
| no_significant_hazards | "No significant hazards" | True only when the contributor explicitly ticks this instead of listing hazards |
| standard_lab_attire_only | "No PPE beyond standard lab attire" | True only when the contributor explicitly ticks this instead of listing protective equipment |
| hazard_pictograms | GHS pictograms | A list of values from the 9 GHS symbols (GHS = Globally Harmonized System of hazard labels) |
| before_use, safe_operation, do_not, emergency | The four guideline sections | |
| emergency_phone | Emergency phone number | |
| emergency_equipment | Nearest emergency equipment | A small JSON object with all six keys (`EYEWASH`, `SAFETY_SHOWER`, `FIRE_EXTINGUISHER`, `SPILL_KIT`, `FIRST_AID_KIT`, `EMERGENCY_STOP`), each `{kind: LOCATION, location}` or `{kind: NOT_APPLICABLE}` |
| photo_id | Photo | |

Hazards and protective equipment get their own tables because students filter by them (US2). Emergency equipment is only displayed, so a JSON object is enough. Each epic's migration adds only the columns that epic writes (E03-D6): E03 created `photos`, `instruments` (without `slug` and `published_revision_id`), `instrument_revisions` (without the review columns and `search_vector`) and the two child tables. E04 added `slug` and `published_revision_id`, and `reviewed_by`, `reviewed_at`, `review_note` and `version` with the review CHECK (PENDING has no reviewer, date or note; APPROVED has reviewer and date; REJECTED also a non-blank note). E05 added the index `instrument_revisions_one_open_update_idx` (I3) and the table `deletion_requests` with the same review CHECK shape (without APPROVED) and an index on `(status, requested_at)` for the queue; it added no `deleted_at` (E05-D1). E06 added no migration: search reads the existing tables, and its `WHERE` columns get no index (E06-D2). E07 added only the table `assistant_usage` (`CreateAssistantUsage`); there is no `search_vector` column or full-text index, because the assistant's search builds its document per query (E07-D3).

| # | Invariant | Requirement | Enforced by |
| --- | --- | --- | --- |
| I1 | The public sees only the published revision of an instrument; a deleted instrument no longer exists | R1, US8, US13 | All public reads go through `PublishedInstrumentsQuery`, search included: `search` starts from `instruments` and joins a revision only through `published_revision_id` with status APPROVED, and takes no caller, so text, every filter and each row's photo and badge come from the live version only, the same for everyone (E06-D1); deleting removes the instrument, every revision with its child rows, its deletion request and the photos no remaining revision shows, in one transaction (E05-D1), so no read path needs a "deleted" filter; integration tests act as an anonymous visitor (M3) |
| I2 | A published revision belongs to its instrument and is APPROVED | R1 | Composite foreign key `instruments (id, published_revision_id) → instrument_revisions (instrument_id, id)`; CHECK: slug and pointer both set or both empty; the approve transaction locks the revision, checks it is PENDING in the version the admin saw, and sets the status and the pointer together; `PublishedInstrumentsQuery` also filters APPROVED |
| I3 | At most one open (PENDING or REJECTED) UPDATE revision per instrument | R6 | `SubmissionsService.suggestUpdate` checks under the instrument's row lock (409 `UPDATE_IN_PROGRESS`); the partial unique index `instrument_revisions_one_open_update_idx` on `instrument_revisions(instrument_id) WHERE kind = 'UPDATE' AND status IN ('PENDING', 'REJECTED')` is the backstop, its 23505 mapped to the same 409 (E05-D2). A page's first (NEW) revision is not limited by it |
| I4 | A submitted page has every required field | R3 | The shared Zod `SafetyPageContent` schema, for create and edit (lists every missing field, including "hazards ≥ 1 or no_significant_hazards, not both" and the same for protective equipment with standard_lab_attire_only); the service writes the revision and its child rows from the parsed body in one transaction; NOT NULL and non-empty CHECKs, and the training and emergency-equipment CHECKs |
| I5 | List values come only from the fixed lists | R4 | Constants in `packages/shared`; CHECK (value IN …) constraints generated from the same constants; lab rooms through a foreign key |
| I6 | Training required ⇒ hazard level is not LOW | R5 | Table CHECK constraint plus a Zod refinement |
| I7 | There is always at least one admin | US14 | Demotion in a transaction that locks the admin rows (`SELECT … FOR UPDATE`) and counts them |
| I8 | Only approved contributors and admins write content | US6, NFR4 | A guard that loads the user from the session on every request, so a new status or role takes effect immediately |
| I9 | A contributor edits only their own PENDING or REJECTED revisions | NFR4, US9 | A service check (`submitted_by = me`) under a row lock, returning 404 otherwise; the author of an APPROVED revision gets 409 `ALREADY_REVIEWED` (E04-D8); saving a REJECTED one resubmits it |
| I10 | AI messages per UTC hour never exceed the limit | R2 | `AssistantUsageService.reserve`, after validation and before the first model call: one atomic `INSERT … ON CONFLICT (hour_bucket) DO UPDATE … WHERE message_count < limit RETURNING`; no row returned means the limit is reached (429 `ASSISTANT_BUSY`, not counted, the model not called); the row lock lets exactly one of two last questions through; a question that reached the model stays counted whatever its reply (E07-D5) |
| I11 | A photo is served only when its revision is published, or to its owner or an admin | R1 | A check in `PhotosService` before any bytes are streamed, asking `PublishedInstrumentsQuery` whether the photo is a published revision's; a replaced photo stays private (E04-D7), also after an approved update |
| I12 | Only the page's author suggests an update; only a contributor author requests deletion, with at most one pending request | US8, US13, NFR4 | A check of `instruments.created_by` (and, for a request, role CONTRIBUTOR) under the instrument's row lock (403 `FORBIDDEN` otherwise, since the page is public; someone else's update stays 404); a PENDING request gives 409 `DELETION_ALREADY_REQUESTED`; the unique `deletion_requests.instrument_id` is the backstop |
| I13 | No deadlock between approve, delete, suggest and request | US8, US13 | Lock order: an instrument's revisions, then the instrument (approve, delete); suggest and request lock only the instrument; `PUT` and reject lock only their own row (E05-D6) |

## 4. API surface

Everything is under `/api`. **Who may call:** Public = anyone; Signed-in = any session, whatever its status; Contributor = approved contributor or admin; Admin = approved admin.

**Auth and meta**

| Method | Path | Who may call | Purpose | Requirement |
| --- | --- | --- | --- | --- |
| POST | /auth/signup | Public | Create a PENDING contributor | US6 |
| POST | /auth/login | Public | Start a session (sets the cookie) | US6 |
| POST | /auth/logout | Signed-in | End the session | US6 |
| GET | /auth/me | Public | Current user, role, status; `{user: null}` for an anonymous visitor (E02-D3) | US6 |
| GET | /meta/lists | Public | Fixed lists and lab rooms | R4, US2 |

**Public reading and assistant**

| Method | Path | Who may call | Purpose | Requirement |
| --- | --- | --- | --- | --- |
| GET | /instruments | Public | Search the published pages, the same answer for every caller (E06-D1): `InstrumentSearchQuery` with `q` (one value, trimmed, at most 200 characters, matching name, manufacturer or model in any case, `%` `_` `\` literal) and the filters `category`, `labRoomId`, `hazard`, `protectiveEquipment`, `hazardLevel`, each repeatable as a plain repeated key (`?hazardLevel=MEDIUM&hazardLevel=HIGH`; no `[]` or commas; Express 5's `simple` parser), at most 50 values each: any value within a filter, every filter and the text together (E06-D5) → `InstrumentSearchResults { items: [{ slug, name, photoId, labRoom, hazardLevel }] }`, alphabetical by name, no paging. 400 `VALIDATION_FAILED` for `q` given twice or too long, or one filter value outside its list (also beside valid ones), empty, over the cap or an unknown room | US1, US2 |
| GET | /instruments/:slug | Public | Published page; any slug that isn't published is 404 | US3, US4 |
| GET | /photos/:id | Public* | Photo bytes as `image/jpeg`, `Cache-Control: private, no-cache` (*I11 applies in the service; everyone else gets 404, E03-D4) | US3, US7, R1 |
| POST | /assistant/ask | Public | One question, the same answer for every caller: `AskAssistantRequest { question }` (trimmed, 1 to 500 characters) → `AssistantReply` (`answered` with `answer` and at least one `{slug, name}` source, or `unknown`). 400 `VALIDATION_FAILED` (`fields: question`); 429 `ASSISTANT_BUSY` for the hourly limit, a provider failure, the provider's rate limit or the deadline. Passes the origin check | US5, R2 |

**Contributor**

| Method | Path | Who may call | Purpose | Requirement |
| --- | --- | --- | --- | --- |
| POST | /photos | Contributor | Upload a photo (≤ 5 MB, JPEG or PNG; multipart field `photo`) → `{id, width, height}` | US7 |
| POST | /submissions | Contributor | New page, submitted as PENDING | US7, R3 |
| POST | /instruments/:slug/updates | Contributor | Suggest an update: a new PENDING `UPDATE` revision. Only the page's author (403 `FORBIDDEN` otherwise); 404 for a page that isn't published; 409 `UPDATE_IN_PROGRESS` while an update is PENDING or REJECTED (I3, I12) | US8, R6 |
| POST | /instruments/:slug/deletion-request | Contributor | Request deletion of a published page → `DeletionRequest`. Only the page's author with role CONTRIBUTOR (403 `FORBIDDEN` otherwise; an admin deletes directly); 409 `DELETION_ALREADY_REQUESTED` while one is PENDING; a rejected request is reused (I12, E05-D4) | US13 |
| GET | /submissions/mine | Contributor | My submissions with status and note; each row has `kind`, and the row of the live version has `livePage` (the open update and the deletion request, E05-D3) | US9 |
| GET | /submissions/:id | Public* | One submission (*the service allows the author and approved admins; everyone else gets 404, E03-D4) | US7, US9, US12 |
| PUT | /submissions/:id | Public* | Edit a PENDING revision (E03), or resubmit a REJECTED one: PENDING again with a new `submitted_at` and the note cleared (E04-D5) (*the service allows only the approved author, I9; the author of an APPROVED revision gets 409 `ALREADY_REVIEWED`; everyone else, admins included, gets 404, E03-D4) | US7, US9 |

**Admin**

| Method | Path | Who may call | Purpose | Requirement |
| --- | --- | --- | --- | --- |
| GET | /admin/users | Admin | Users with `status=PENDING` (oldest first) or `status=APPROVED` (by name) | US10, US14 |
| POST | /admin/users/:id/approve | Admin | Approve a sign-up | US10 |
| POST | /admin/users/:id/reject | Admin | Reject a sign-up | US10 |
| PUT | /admin/users/:id/role | Admin | Make or remove an admin (I7) | US14 |
| GET | /admin/review-queue | Admin | Pending new pages, updates and deletion requests, oldest first (`submitted_at` or `requested_at`, then id), each with `kind` `NEW`, `UPDATE` or `DELETION_REQUEST` | US11 |
| GET | /admin/submissions/:id | Admin | The preview: one submission of any status as `SafetyPageDisplay`, with its `version` (E04-D4) and, for an update, `liveSlug`, from which the web reads the live version through the public route (E05-D5) | US12 |
| POST | /admin/submissions/:id/approve | Admin | Publish the `version` the admin saw (I2, E04-D2) | US12 |
| POST | /admin/submissions/:id/reject | Admin | Reject; a note is required | US12 |
| DELETE | /admin/instruments/:slug | Admin | Hard delete of a published page → `DeletedInstrument` (slug, name): the instrument, every revision, its deletion request and their photos, in one transaction (E05-D1); 404 for a slug that isn't published. Like every DELETE it needs `Content-Type: application/json` (§5) | US13 |
| GET | /admin/deletion-requests/:id | Admin | One deletion request of any status with the live page as the public sees it (`DeletionRequestReview`, never the note) | US12, US13 |
| POST | /admin/deletion-requests/:id/reject | Admin | Reject a pending deletion request; a note is required; 409 `ALREADY_REVIEWED` ("This request has already been reviewed.") once it isn't pending | US12, US13 |

Request and response bodies are Zod schemas in `packages/shared`. Each epic's design names them. A route that is Public* at the guard decides in its service and answers 404 to every caller it doesn't allow, so the guard's 401 or 403 never reveals that unpublished content exists (E03-D4).

## 5. Auth and authorisation

- **Sign-up and login:** email and password. Passwords are hashed with Node's built-in `scrypt` (random salt, compared in constant time).
- **Session:** sign-up and login create a random 32-byte token. The browser keeps it in the `labsafe_session` cookie: `httpOnly`, `SameSite=Lax`, `Path=/`, and `Secure` when `COOKIE_SECURE` is true (default: only when `NODE_ENV=production`, because the test copy on :4100 is plain HTTP). The database keeps only its SHA-256 hash, valid for 7 days from login (not extended by use). Logout deletes the row.
- **Every request** loads the user from the session, so approving, rejecting or changing a role takes effect at the user's very next request (US10, US14).
- **Cross-site request forgery:** the app is served from one origin, the cookie is `SameSite=Lax`, and a global `RequestOriginGuard` refuses (403) every POST, PUT, PATCH or DELETE unless it carries `Content-Type: application/json` or `multipart/form-data` and, when an `Origin` header is present, its host equals the `Host` header. In development the Vite proxy keeps `Host` unchanged (`changeOrigin: false`) so the check passes.
- **Guards:** one global `AccessGuard` with four levels from `apps/api/src/common/access.ts`: `@Public()`, `@SignedIn()` (any session, used by logout), `@Contributor()` (status APPROVED, role CONTRIBUTOR or ADMIN) and `@Admin()` (status APPROVED, role ADMIN). A route with no decorator is refused with 403 for everyone. It runs after `RequestOriginGuard`.
- **The first admin** is created at start-up from `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_PASSWORD` and `BOOTSTRAP_ADMIN_NAME` when no admin exists (PRD §7). All three or none: a partial set stops the start-up with one line naming the missing settings; with none set and no admin, the app starts and logs a warning. If the email already has an account, that account becomes an approved admin and keeps its password (risk in §11). No other names are read (for example `SEED_ADMIN_*`).

| Role | Read and search, assistant | Write own submissions | Review, users, delete |
| --- | --- | --- | --- |
| Anonymous student | ✓ | – | – |
| PENDING or REJECTED account | ✓ | – | – |
| Approved contributor | ✓ | ✓ | – |
| Admin | ✓ | ✓ (and may approve their own) | ✓ |

Only a page's author suggests updates to it, and only a contributor author requests its deletion (I12); an admin deletes directly.

## 6. Critical flows

Each flow is drawn as boxes and arrows. A numbered list follows it, so it can be read without the diagram too.

### 6.1 Suggest an update, then approve it (US8, US12, R1, R6)

```mermaid
flowchart TD
  A["1 · The page's author edits the page<br/>and clicks Submit"] --> B{"2 · Is an update<br/>pending or rejected?"}
  B -- yes --> B1["Refused: 409 UPDATE_IN_PROGRESS<br/>'An update is awaiting review.'"]
  B -- no --> C["3 · New revision saved<br/>status = PENDING"]
  C --> D["Students still see the<br/>old approved version"]
  C --> E["4 · Admin opens the review queue<br/>and previews the update"]
  E --> F{"5 · Admin decides"}
  F -- reject with note --> G["status = REJECTED<br/>contributor sees the note"]
  F -- approve --> H["6 · In one transaction:<br/>status = APPROVED and<br/>instrument points to this revision"]
  H --> I["Students now see<br/>the new version"]
```

1. The page's author (`instruments.created_by`, I12) edits a copy of the published page, from its row in "My submissions", and submits it.
2. Only one open (pending or rejected) update per instrument is allowed (I3). If one exists, the request is refused; in the app, "Suggest an update" opens that update instead.
3. The new revision is saved as PENDING. The instrument still points to the old approved revision, so students see no change.
4. The admin sees the update in the review queue and previews it exactly as students would.
5. Rejecting needs a note; the author sees it in "My submissions" and can fix and resubmit. Until approval the author may keep changing the update, and every save sends it back to the admin (E04 `PUT`).
6. Approving changes the status and moves the instrument's pointer in the same transaction (I2), so there is never a moment where students see something unapproved. The slug never changes, so an update that renames the instrument renames the page at the same address.

### 6.2 Search, then open a page (US1 to US3, M1, M2)

```mermaid
flowchart LR
  A["1 · Student types 'rotary'<br/>and picks filters"] --> B["2 · Web app calls<br/>GET /api/instruments"]
  B --> C["3 · Database searches only<br/>published pages"]
  C --> D["4 · Result list:<br/>name, photo, room, hazard level"]
  D --> E["5 · Student clicks a result"]
  E --> F["6 · Web app loads the page<br/>and its photo"]
  F --> G["Safety page shown<br/>(target: within 3 s of step 1)"]
```

1. The student types a search term and presses Enter or "Search", or ticks filters (category, room, hazard type, protective equipment, hazard level; several values each), which apply at once. The search lives in the page address, so Back restores it (E06-D3).
2. The web app sends one request with the term and filters as repeated query keys (E06-D5).
3. The database matches name, manufacturer and model, ignoring case, and only among published pages, reading only their live version (I1, E06-D1; a deleted page no longer exists, E05-D1).
4. The results appear within 1 s (M2).
5. The student opens a result.
6. The page and its photo load; the whole journey is at most 3 s (M1).

### 6.3 Ask the assistant (US5, R2)

```mermaid
flowchart TD
  A["1 · Student asks a question"] --> B{"2 · Hourly limit<br/>reached?"}
  B -- yes --> B1["'Try again later'"]
  B -- no --> C["3 · Server sends the question<br/>to the model, with three tools"]
  C --> D["4 · Model calls search_safety_pages<br/>(published pages only)"]
  D --> E["5 · Model calls get_safety_page<br/>for the best match"]
  E --> F["6 · Model calls give_answer<br/>with answer + sources"]
  F --> G{"7 · Were the sources really<br/>read in this request?"}
  G -- yes --> H["Answer with links<br/>to the source pages"]
  G -- no --> I["'I don't know'"]
```

1. The student asks one question; there is no chat history.
2. The server adds 1 to this hour's message count (I10). If the limit is reached, the student sees "try again later" and the model is not called.
3. The server sends the question to the model together with three tools: `search_safety_pages`, `get_safety_page` and `give_answer` (E07-D2).
4. The model searches the published pages with `search_safety_pages`.
5. The model reads the most relevant page with `get_safety_page` (at most 3 tool rounds in total, at most 3 tool calls a round).
6. The model calls `give_answer` with its status, answer and the pages it used. If it has not done so after 3 rounds, a 4th call offers only `give_answer`, forced; when the provider refuses a round because the model wrote text instead of a tool call, that forced call comes at once (still at most 4 calls).
7. The server keeps only sources that the model actually read during this request. If none remain, the answer becomes "I don't know". Every answer and every "I don't know" shows the "check the safety page" note. A provider failure, its rate limit or the 15 s deadline gives "try again later"; the question stays counted.

## 7. Search · photo storage · AI assistant

**Search (US1, US2, NFR1).**
- Built in E06 as `PublishedInstrumentsQuery.search` ([E06 design](../epics/E06-search-filters/design.md)): one SQL statement, no paging, ordered by `lower(name)`, then slug.
- Name search is PostgreSQL `ILIKE` on name, manufacturer and model (case-insensitive substring match) with a bound `%…%` pattern whose `\`, `%` and `_` are escaped (`ILIKE … ESCAPE '\'`). **No search index and no `pg_trgm`** (E06-D2, approved by the user on 2026-12-11): at about 100 rows a scan is faster than a trigram index, and the timed test measures it. Adding an index later is one migration.
- Filters: `IN (…)` on the published revision's category, room and level, and `EXISTS … IN (…)` on `revision_hazards` and `revision_protective_equipment`, so a page is listed once even when it matches two values. Several values per filter come as repeated query keys (E06-D5). Unknown room ids are refused before searching.
- Only published revisions are searched: the query joins a revision only through `published_revision_id` (I1, E06-D1). A deleted page's rows are gone (E05-D1), so no extra filter is needed. Integration and browser tests cover a pending or rejected new page, a pending, rejected and approved update of a live page (by text and by every filter), a deletion request and a deleted page (M3).
- Measured on the 50-page test seed: p95 M2 about 0.1–0.4 s and M1 about 0.3–0.9 s at both widths, against 1 s and 3 s. No separate search engine is needed.

**Photos (US7, NFR5).**
- Uploads are limited to 5 MB and to JPEG or PNG, checked by reading the file's content, not trusting its stated type.
- `sharp` reads the format from the bytes (anything other than JPEG or PNG, or a file it can't decode, is 415 `PHOTO_TYPE`), then re-encodes each photo to JPEG: auto-rotated, at most 1600 px on its longer side and never enlarged, transparency flattened on white, quality 80, with no metadata, which removes EXIF data such as GPS coordinates (E03-D8). The result (about 200–400 KB) is stored in the `photos` table.
- A file over 5 MB is refused by multer's limit as 413 `PHOTO_TOO_LARGE`; the photo is uploaded on its own and the page refers to it by `photoId` (E03-D1).
- Photos are served with `Cache-Control: private, no-cache` and `X-Content-Type-Options: nosniff`, and only when I11 allows.
- Storing photos in the database keeps us within free hosting: Render's disk is wiped on restart, and Neon's 0.5 GB comfortably holds a few hundred re-encoded photos.

**AI assistant (US5, R2).**
- **Model:** the open-weight `openai/gpt-oss-120b` (Apache 2.0), served by Groq's free tier through its OpenAI-compatible Chat Completions API with tool calling.
- **Swappable:** the provider sits behind an `LlmProvider` interface. Base URL, model and key come from configuration, so OpenRouter or a local Ollama `gpt-oss-20b` can be swapped in without code changes.
- **One question at a time**, no history: the "librarian" from the brief. It has two tools:
  - `search_safety_pages(query)`: `PublishedInstrumentsQuery.searchText` (E07-D1), PostgreSQL full-text search over the published revisions only, computed per query with no stored column or index (E07-D3): any word of the query (`plainto_tsquery('english', …)` with AND turned into OR, always bound) against a document weighted name, manufacturer and model first, then hazards and protective equipment with their notes, then the description, the four guideline sections and the emergency phone; ranked by `ts_rank`, then name; at most 5 slugs and names.
  - `get_safety_page(slug)`: `findBySlug`, the published revision as compact text (no contributor, note, earlier version or photo).
  - `give_answer(status, answer, sources)`: the final reply (E07-D2).
- **Limits:** at most 3 tool rounds per question, at most 3 tool calls run per round, then one forced `give_answer` call: at most 4 model calls. A provider refusal because the model gave no tool call (Groq's 400 `tool_use_failed` or `output_parse_failed`, the failure kind `no-tool-call`) brings the forced call forward. Plain text in a successful reply is "unknown".
- **Answer format:** the model's final reply is the `give_answer` tool call `{status: "answered" | "unknown", answer, sources: [slug]}` (E07-D2; Groq's gpt-oss does not combine structured outputs with tools). The server drops any source that was not fetched with `get_safety_page` during this request, keeps the rest once each in order, and cuts the answer at 4000 characters. An "answered" reply with no remaining source or an empty answer becomes "unknown". The answer is shown as plain text, never as HTML or Markdown; the UI always adds the PRD's "check the page" note.
- **The request** (`OpenAiCompatibleProvider`, Node's `fetch`, no SDK, E07-D4): `POST <AI_BASE_URL>/chat/completions` with the key as a Bearer token, `tool_choice` `required` (or the forced tool), `reasoning_effort: low`, `max_completion_tokens` 1024, `temperature` 0.
- **Errors:** every model failure is an `LlmUnavailableError` of kind `error`, `rate-limit` (provider 429), `timeout` (`AI_TIMEOUT_MS`, default 15 s, one deadline for every call of the question), `bad-response` or `no-tool-call`, and each returns the same 429 `ASSISTANT_BUSY` "try again later" as R2. A non-2xx reply logs one line with the status and the provider error's `type`, `code` and `message`, at most 300 characters with the key masked; never the key, the request, the question or the answer.
- **Tests:** a deterministic `FakeLlmProvider` (the default `AI_PROVIDER=fake`; refused when `NODE_ENV=production`) drives the real loop, and trigger phrases in the question force the edge cases (a cited page not read, markup, no tool call, looping, provider error, rate limit, slowness). Every automated test uses it; the real provider's unit tests stub `fetch`. `pnpm eval:assistant` runs the 20-question M6 check against the real provider; it is run by hand, not part of `pnpm verify` (§9).

## 8. Error model

Every error response looks like this:

```json
{ "statusCode": 400, "code": "VALIDATION_FAILED", "message": "…", "fields": [{ "path": "hazards", "message": "Required" }] }
```

| Status | Code | When |
| --- | --- | --- |
| 400 | VALIDATION_FAILED | Zod validation failed; `fields` names every missing or invalid field (R3) or query parameter (E06 search: `q`, a filter, an unknown `labRoomId`) |
| 401 | UNAUTHENTICATED · INVALID_CREDENTIALS | No session or an expired one · wrong email or password at login (one message for both) |
| 403 | FORBIDDEN | Wrong role, the account is not approved, the route declares no access level, or a data-changing request failed the origin check |
| 404 | NOT_FOUND | Missing, or not visible to this caller. Unpublished content is always a 404, never a 403, so its existence is not revealed (R1) |
| 409 | UPDATE_IN_PROGRESS · DELETION_ALREADY_REQUESTED · LAST_ADMIN · EMAIL_TAKEN · USER_NOT_PENDING · USER_NOT_APPROVED · ALREADY_REVIEWED · SUBMISSION_CHANGED | I3 ("An update is awaiting review."), a second pending deletion request (I12), I7, sign-up, approving or rejecting an account that is no longer pending, changing the role of an account that is not approved, approving or rejecting a page or a deletion request that is no longer pending (or the author saving an approved one), approving a page the author changed since the preview |
| 413 / 415 | PHOTO_TOO_LARGE · PHOTO_TYPE | Photo upload over 5 MB · content not a JPEG or PNG (E03). A request without a file is 400 `VALIDATION_FAILED` on `photo`; the JSON body parser's 413 stays `REQUEST_REJECTED` |
| 429 | ASSISTANT_BUSY | R2 limit reached, or the model is unavailable: a provider error, its rate limit, an unreadable reply, a reply refused for no tool call, or the `AI_TIMEOUT_MS` deadline (E07). Always "The assistant is busy. Try again later." |

The error codes are a shared enum in `packages/shared`. E01 also defines 503 `SERVICE_UNAVAILABLE` (health check), `REQUEST_REJECTED` (any other client error that has no specific code yet, with a generic message) and 500 `INTERNAL_ERROR`. The global Nest exception filter keeps a client error's 4xx status only for an `HttpException` or an Express request error with `expose === true` (for example the body parser's 413); everything else, including another library's error that carries a 4xx `status`, becomes 500 `INTERNAL_ERROR` with no internal details.

## 9. Testing strategy and the tooling contract

| Level | Tool | Covers |
| --- | --- | --- |
| Unit | Vitest | Pure rules: Zod schemas (R3, R5), slugs, hour buckets, assistant source checks; the assistant loop with a scripted model; the real provider with a stubbed `fetch` |
| Backend integration (`auto: api`) | Vitest + Supertest + Nest app on `labsafe_test` | Every endpoint; the role matrix for each role that must be refused (NFR4); anonymous leak tests (M3); I2, I3, I7, I10 under real constraints |
| Web component (`auto: web`) | Vitest + Testing Library + MSW | Forms, loading, empty and error states, filters |
| End-to-end (`auto: e2e`) | Playwright against the built app on :4100 | User journeys at 375 px and desktop width; the timed M1 and M2 test (`search-speed.spec.ts`: 20 searches on the seed, p95 by nearest rank, fails over 1 s or 3 s, since E06); every screen at 375 px (`every-screen-375.spec.ts`, mobile project only) |
| Manual / on demand | Lighthouse (`npx`, not a dependency, against `pnpm qa:serve`, scores in the story's `qa.md`), `pnpm eval:assistant` | M5, M6 |

**The e2e seed (E06-D4).** A Playwright setup project `seed` (`e2e/tests/search-seed.setup.ts`), on which `desktop` and `mobile` depend, publishes at least 50 pages with a realistic 1600 px photo (`e2e/helpers/search-seed.ts`, fixture `e2e/fixtures/instrument-photo.jpg`) **through the running test app's HTTP API**: a fixed `@labsafe.test` contributor, approved by the setup admin, submits each page and the setup admin approves it, so every photo goes through the real re-encoding. It runs only against `TEST_BASE_URL` on :4100, never SQL, and skips when the first seeded page is already listed. The seed covers every category, room, hazard level, hazard type and protective equipment item; no seeded name contains "Rotary evaporator" or "Büchi". Since E07 the same project also runs the assistant seed (`e2e/helpers/assistant-seed.ts`, its own contributor): a pending and a rejected new page, a published page with a pending update, one with a rejected update and a deleted page, each with words found on no other page, checked as an anonymous visitor to be unfindable. Integration tests do not see either seed (neither is in `test:db:prepare`), and the development database is never seeded.

Each automated test's title starts with its story and acceptance criterion, for example `it('S02.1 AC2 refuses a non-admin with 403', …)`, so the documentation check can trace it. E01's tests keep their `TC-…` titles.

**How each required command is provided:**

| Command | What it runs |
| --- | --- |
| `pnpm db:up` | `docker compose up -d --wait db db-test` (`postgres:15`; dev on 5442 with a volume, `labsafe_test` on 5443 on tmpfs) |
| `pnpm dev` | `concurrently`: shared `tsup --watch`, Nest watch on :3000 (loads the repository-root `.env`), Vite on :5173 (proxies `/api`) |
| `pnpm typecheck` | build `@labsafe/shared`, then `tsc --noEmit` in every package |
| `pnpm verify` | prettier check → eslint → typecheck → unit and web tests → backend integration tests → build → docs:check |
| `pnpm e2e` | build → reset `labsafe_test` and run migrations (`test:db:prepare`) → Playwright starts the built app on :4100 with `e2e/test-env.ts`, whose `BOOTSTRAP_ADMIN_*` values give the fresh copy one setup admin → the `seed` setup project (above) → the specs at desktop and 375 px; `TEST_ENV` and the integration config set `AI_PROVIDER=fake`, so neither needs a key or the network |
| `pnpm qa:serve` | build → `test:db:prepare` → start the built app on :4100 with the same test settings as e2e, run the same seeds once it answers (a seed failure stops it with exit code 1), print `QA server: http://localhost:4100`, keep running; start, health, seed and stop live in `e2e/helpers/test-server.ts` |
| `pnpm qa:serve:ai` | key check (`e2e/check-real-ai.ts`: no `AI_API_KEY` in `.env` prints one line and exits 1 before anything else) → build → `test:db:prepare` → the `qa:serve` copy with `AI_PROVIDER=openai-compatible` and only `AI_BASE_URL`, `AI_API_KEY` and `AI_MODEL` read from `.env` by `e2e/helpers/real-ai-env.ts` (`util.parseEnv`, E07-D6); every other setting from `TEST_ENV`, so the database stays `labsafe_test`; prints `QA server (real AI model): http://localhost:4100` |
| `pnpm eval:assistant` | the same key check → build → `test:db:prepare` → its own real-model test copy with both seeds → the 20 fixed questions (`e2e/helpers/assistant-eval-questions.ts`), 30 s apart, a busy reply retried at most twice after 60 s → each question, reply, links and PASS or FAIL, then the three M6 scores; exit 0 only when every target is met. One run counts (M6) |
| `pnpm docs:check` | `node .claude/tools/docs-check.mjs` |

Extra scripts: `db:migrate` and `db:seed` (development database; each run needs the user's approval). `pnpm verify`, `pnpm e2e`, `pnpm qa:serve`, `pnpm qa:serve:ai` and `pnpm eval:assistant` all use `labsafe_test`, so they never run at the same time. The last two call the real provider with the user's key and its daily limit, so they run only with the user's approval (E07 design open question A). Every command that resets `labsafe_test` goes through one guard that accepts only database `labsafe_test` on port 5443 of `localhost` / `127.0.0.1`, with no query string or hash (E01 design §6).

## 10. Environments, ports, configuration

- **Ports:** development database 5442, test database 5443, API (dev) 3000, Vite (dev) 5173, test app 4100. Port 5432 is never used (another project uses it).
- **Configuration:** environment variables, validated by a Zod schema at start-up, which fails fast on a bad value. `.env.example` lists them, and `.env` is never committed or read by agents.
  - `DATABASE_URL`, `PORT`, `NODE_ENV`, `WEB_DIST_DIR` (test and production only), `COOKIE_SECURE` (`true` or `false`; unset means true only in production)
  - `AI_PROVIDER` (`fake`, the default, | `openai-compatible`; production refuses `fake` and an unset value), `AI_BASE_URL` (`http` or `https`, default `https://api.groq.com/openai/v1`), `AI_API_KEY` (required for `openai-compatible`; empty in `.env.example`, never in the repository), `AI_MODEL` (default `openai/gpt-oss-120b`), `AI_HOURLY_LIMIT` (whole number ≥ 1, default 100), `AI_TIMEOUT_MS` (100 to 60000, default 15000)
  - `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_PASSWORD`, `BOOTSTRAP_ADMIN_NAME`: all three or none, each checked with the sign-up rules (§5)
- **Production:**
  - A multi-stage `Dockerfile` builds web and API into one Node 24 image. Render runs it as a free web service and deploys automatically when `master` is pushed. At start-up the container runs the migrations, then starts the server.
  - Neon free Postgres 15 is used with `sslmode=require`. The secrets live in Render's environment settings.
- **Schema changes** happen only through TypeORM migration files (`synchronize: false`).

## 11. Risks

| Risk | Effect | Mitigation |
| --- | --- | --- |
| Render free service sleeps after 15 minutes idle; waking takes about 1 minute | The first visit to the demo link is slow. M1 is measured on the local test stack (PRD §5), so the metric itself is not affected | Open the link a minute before a demo. The image is portable, so moving to another host only needs a configuration change |
| Groq free-tier limits (the user's key in E07: 10 requests a minute and 100 requests a day; one question takes 3 or 4 requests, so about 25 to 33 questions a day for everyone) | Sustained assistant use hits the provider limit long before our R2 limit does; E07's one counted M6 run ran out on its last 3 questions | Provider 429 is shown as "try again later". Keep the tool output compact. For the demo (E08): a key or provider with a higher daily limit, or a much lower `AI_HOURLY_LIMIT`, and no other real questions on the day M6 is measured |
| The model calls tools wrongly or cites something it did not read | Wrong safety advice (the PRD's top risk) | Sources are verified on the server; anything unverified falls back to "unknown"; M6 is measured before release |
| Free-tier terms change (Render, Neon, Groq) | The demo link breaks | Everything is configuration plus one Docker image and plain Postgres; no vendor-specific features |
| `sharp` is a native dependency | Install trouble with pnpm 11 | Approve it in `allowBuilds:` in `pnpm-workspace.yaml`; it ships prebuilt binaries for macOS and Linux |
| Neon storage of 0.5 GB | The photos table fills up | Re-encoding keeps each photo around 300 KB; the PRD assumes at most about 100 instruments |
| While no admin exists, anyone may sign up with the address later put in `BOOTSTRAP_ADMIN_EMAIL` (there is no email verification) | At the next start that account becomes admin with its own password | Set the three `BOOTSTRAP_ADMIN_*` settings before the first public start (E08), with a password of your own, never the `.env.example` placeholder |

## 12. Decisions

| # | Decision | Why | Alternatives considered | Date |
| --- | --- | --- | --- | --- |
| D1 | pnpm monorepo: `apps/api`, `apps/web`, `packages/shared`, `e2e` | One repo, one shared contract, one `pnpm verify` | Separate repos | 2026-10-29 |
| D2 | Contract-first: Zod schemas in `packages/shared`, used by API validation, web forms and MSW mocks | Backend and frontend tickets can't drift apart; R3 errors list the exact fields | OpenAPI codegen; class-validator DTOs | 2026-10-29 |
| D3 | Revision model: page content lives only in `instrument_revisions`, and public reads only follow `published_revision_id` | Makes R1 and US8 a data invariant, not a UI convention | Draft and live columns on one row; a status flag on the page | 2026-10-29 |
| D4 | TypeORM with migrations only, on PostgreSQL 15 | The agents are set up for TypeORM; `postgres:15` is already downloaded and Docker Hub may be unreachable | Prisma, Drizzle; Postgres 16+ | 2026-10-29 |
| D5 | Server-side sessions: an opaque token in an httpOnly cookie, hashed in the database | Approving a user, rejecting one or changing a role takes effect immediately (US10, US14); simple logout | JWT (stale role until it expires) | 2026-10-29 |
| D6 | Password hashing with Node's built-in `scrypt` | Secure, and no native build to approve | argon2, bcrypt | 2026-10-29 |
| D7 | One origin: Nest serves the built SPA in test and production; Vite proxies in development | No CORS, a simple cookie and CSRF setup, one deployable unit | Separate web and API hosts | 2026-10-29 |
| D8 | React SPA with Vite, React Router, TanStack Query, Tailwind CSS and react-hook-form | Fast client navigation for M1; little to learn | Next.js (server rendering is not needed, and it is heavier to host) | 2026-10-29 |
| D9 | Search inside PostgreSQL: `ILIKE` with an escaped, bound pattern and **no index** for name search (E06-D2, replacing the planned `pg_trgm` index); full-text search for the assistant, computed per query over the published revision with no `search_vector` column or index (E07-D3) | Meets NFR1 at our scale with nothing extra to host; at about 100 rows a scan beats a trigram index, which would cost an extension and a migration for nothing; the timed test proves M1 and M2 | Meilisearch or Elasticsearch; embeddings with pgvector (not in the local `postgres:15` image); a `pg_trgm` GIN index (the first choice, dropped in E06) | 2026-10-29, changed 2026-12-23 and 2027-01-01 |
| D10 | Photos re-encoded with `sharp` and stored in PostgreSQL (`bytea`) | Free hosting has no persistent disk; removes EXIF and GPS data (NFR5); small enough for Neon free | Local disk (lost on Render); S3 or R2 (another account and its secrets) | 2026-10-29 |
| D11 | Open-weight `gpt-oss-120b` on Groq's free tier through an OpenAI-compatible API, behind `LlmProvider`, with `FakeLlmProvider` in tests | The user asked for an open-source model with tool use at no cost; one configuration change switches to OpenRouter or Ollama | Claude or OpenAI (paid, not open source); self-hosted Ollama (no free hosting can run it) | 2026-10-29 |
| D12 | The assistant is a single-question, tool-using librarian (`search_safety_pages`, `get_safety_page`, at most 3 rounds) and its sources are verified on the server; its final reply is a third tool, `give_answer`, forced on a 4th call (or at once when the provider refuses a reply without a tool call), instead of JSON in the message (E07-D2) | The user chose single questions; grounded answers (US5) that can be measured (M6); Groq's gpt-oss does not combine structured outputs with tools, and tool arguments are its reliable structured channel | Sending all pages in the prompt; chat history; JSON in the message text or `response_format` (the first plan) | 2026-10-29, changed 2027-01-01 |
| D13 | Hosting: Render free web service (Docker) plus Neon free Postgres | A free, shareable link; Neon's free database does not expire, while Render's free Postgres does after 30 days | Koyeb, Railway (no lasting free tier); Supabase (pauses after a week idle) | 2026-10-29 |
| D14 | Testing: Vitest everywhere (API through `unplugin-swc`), Supertest, MSW, Playwright; test titles start with their story and acceptance criterion (`S02.1 AC2 …`; E01 kept `TC-…` ids) | One test runner, and traceability that the docs check can verify | Jest for the API | 2026-10-29 |
| D15 | Fixed lists are TypeScript constants in `packages/shared`, mirrored by CHECK constraints; lab rooms are a seeded table | R4 is enforced in one place for code and database; rooms need display names | Postgres enum types (harder to change); lookup tables for every list | 2026-10-29 |
| D16 | Deleting a page is a hard delete in one transaction: the instrument, every revision with its child rows, its deletion request, and the photos no remaining revision shows (E05-D1) | Nothing deleted can leak, because nothing remains; search (E06) and the assistant (E07) need no "deleted" filter; no restore is required; the slug becomes free for a new page | Soft delete with `deleted_at` (every read path, now and in E06, E07, must filter it; one forgotten filter is a leak) | 2026-11-26 |

## 13. Changes

- **2026-10-30** (E01 `/epic-done`): §9 tooling table aligned with the built root scripts — `db:up` uses `--wait`, `typecheck` builds shared first, `dev` loads `.env` from the repository root, and `pnpm e2e` / `pnpm qa:serve` run **build → `test:db:prepare`** (not reset-then-build). E01 has no e2e seed or assistant env yet; those steps are noted for later epics.
- **2026-11-16** (E01 design update after the fixes of epic-review F1, F2): §8 names the E01 codes (`SERVICE_UNAVAILABLE`, `REQUEST_REJECTED`, `INTERNAL_ERROR`) and says a non-`HttpException` error keeps its 4xx status only with `expose === true`; §9 adds `pnpm qa:serve` to the commands that share `labsafe_test` and describes the test-database guard (no `?`/`#`, `localhost`/`127.0.0.1` only, `labsafe_test`, port 5443).
- **2026-11-24** (E02 `/complete-epic`): §4 `GET /auth/me` is Public and answers `{user: null}` to an anonymous visitor (E02-D3); Signed-in means any status, Admin an approved admin; `GET /admin/users` names its two `status` values. §5 describes what was built: the `labsafe_session` cookie with `Secure` from `COOKIE_SECURE`, the `RequestOriginGuard` rule and the dev proxy, the four access levels including `@SignedIn()`, and the first admin from `BOOTSTRAP_ADMIN_*` (all three or none; `SEED_ADMIN_*` is not read). §8 adds `INVALID_CREDENTIALS`, `USER_NOT_PENDING`, `USER_NOT_APPROVED` and the other 403 causes. §9 and D14: test titles use story and criterion since E02; `pnpm e2e` starts with a setup admin. §10 adds `WEB_DIST_DIR` and the `COOKIE_SECURE` and `BOOTSTRAP_ADMIN_*` rules. §11 adds the first-sign-up risk of `BOOTSTRAP_ADMIN_EMAIL` (S02.2 review F3).
- **2026-11-25** (E03 `/complete-epic`): §2 `instruments` holds only entities so far. §3 `slug` is empty until the first approval and then never changes (E03-D3); each epic adds only the columns it writes (E03-D6), so `search_vector` comes with E06/E07; the shape of `emergency_equipment`; I4 says where completeness is enforced as built (the shared `SafetyPageContent` schema, the transaction from the parsed body, the CHECKs). §4: `GET` and `PUT /submissions/:id` and `GET /photos/:id` are Public at the guard and decided by the service with 404 for everyone else (E03-D4); `POST /photos` names its field and response. §7 "Photos": the format check, the E03-D8 re-encoding and the served headers. §8: when `PHOTO_TOO_LARGE` and `PHOTO_TYPE` apply, the 400 without a file, and that the body parser's 413 stays `REQUEST_REJECTED`.
- **2026-11-26** (E04 `/complete-epic`): §2 `instruments` is a real module with the public read. §3 the diagram and tables add `reviewed_at`, `version` and the slug rules; the E04 columns and the review CHECK; I2 names the composite key as built (`instruments (id, published_revision_id)`), the published CHECK and the version check; I9 the 409 for an approved page (E04-D8) and the resubmission; I11 the published-photo check (E04-D7). §4 adds `GET /admin/submissions/:id` (E04-D4), says approve publishes the version seen (E04-D2) and what `PUT /submissions/:id` does with a rejected or approved page. §8 adds `ALREADY_REVIEWED` and `SUBMISSION_CHANGED`.
- **2026-12-09** (E05 `/complete-epic`): hard delete instead of the planned `deleted_at` (new D16 from E05-D1): §3 drops `instruments.deleted_at`, I1 no longer filters deleted pages, §6.2 and §7 search no longer say "non-deleted". §3 adds the `deletion_requests` table (E05-D4) to the diagram and tables, `created_by` as the page's author (E05-D3), I3 as built (one open, PENDING or REJECTED, update per instrument, under the instrument lock with the partial index `instrument_revisions_one_open_update_idx` as backstop, E05-D2), new I12 (author-only suggest and request) and I13 (lock order, E05-D6). §4 adds `POST /instruments/:slug/deletion-request`, `GET /admin/deletion-requests/:id` and `POST /admin/deletion-requests/:id/reject`, describes `DELETE /admin/instruments/:slug` as the hard delete it is, and adds `kind` and `livePage` to My submissions, `liveSlug` to the preview and deletion requests to the queue. §5 notes who may suggest and request. §6.1 is the author-only, one-open-update flow. §8 replaces the never-built `PENDING_UPDATE_EXISTS` with `UPDATE_IN_PROGRESS` and adds `DELETION_ALREADY_REQUESTED`.
- **2026-12-23** (E06 `/complete-epic`): search as built. §7 and D9: name search is `ILIKE` with an escaped, bound pattern and **no `pg_trgm` index** (E06-D2, the user's "no search index" of 2026-12-11), filters `IN (…)` and `EXISTS … IN (…)`, measured M1 and M2. §3: E06 added no migration or column, `search_vector` moves to E07, and I1 names `search`, which reads only the published revision and takes no caller (E06-D1). §4: `GET /instruments` with its real parameter names (`labRoomId`, `protectiveEquipment`, `hazardLevel`), `q` once, each filter as a repeated key (E06-D5), the response and its 400s. §6.2: Enter or "Search" runs the text, filters apply at once, the search lives in the address (E06-D3). §8: no new error code; `VALIDATION_FAILED` names query parameters too. §9: the e2e seed through the test app's API in a Playwright `seed` project and in `pnpm qa:serve` (E06-D4), the timed and every-screen tests, Lighthouse by hand. §2: the `instruments` module searches; `e2e/` holds the seed.
- **2027-01-01** (E07 `/complete-epic`): the assistant as built. D12 and §7: the final reply is the `give_answer` tool, forced on a 4th call, instead of JSON in the message (E07-D2), and a provider refusal for no tool call (Groq 400 `tool_use_failed` / `output_parse_failed`, S07.4 B1) brings that call forward, still at most 4 calls; at most 3 tool calls a round; the request settings; the failure kinds, the one deadline and the provider error log line (type, code, message, 300 characters, never the key, request or question). D9, §3 and §7: full-text search per query with no `search_vector` column (E07-D3; the search is `plainto_tsquery` turned into OR, not `websearch_to_tsquery`), the row dropped from the content columns; `assistant_usage` gains its timestamps, CHECK and the no-`id` exception; I10 says where and when the count is reserved. §1, §2 and §9: `pnpm qa:serve:ai` and `pnpm eval:assistant` (E07-D6), the assistant seed, `AI_PROVIDER=fake` in every automated test. §4 the endpoint's contract; §6.3 three tools; §8 the 429 causes; §10 every `AI_` setting with its rule and default (`AI_TIMEOUT_MS` added); §11 the Groq limits seen in E07 (10 a minute, 100 a day).
