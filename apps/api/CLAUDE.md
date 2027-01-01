# API coding rules (`apps/api`)

NestJS 11, TypeORM 0.3, PostgreSQL 15, Zod 4 from `@labsafe/shared`. Built with the Nest CLI and SWC.

## Layout

```
src/
  main.ts · app.module.ts
  common/              config, error filter, validation pipe, AppException, guards
  db/                  data-source.ts, migrations/, sql-list.ts (`sqlList`, `valuesOf` for CHECKs)
  modules/<name>/      <name>.module.ts, <name>.controller.ts, <name>.service.ts, <name>.entity.ts
test/
  unit/                unit tests, mirroring src/ (test/unit/common/config.test.ts)
  *.int.test.ts        integration tests against the real app and labsafe_test
  helpers.ts, auth-helpers.ts, page-helpers.ts, setup-file.ts, global-setup.ts, fixtures/
```

**Modules:** `auth` (sessions, guards), `users` (accounts, admin users), `meta` (fixed lists, lab rooms), `health`, `photos` (upload and serving; exports `PhotosService` for the ownership check; imports `InstrumentsModule` to serve a published page's photo to anyone), `submissions` (submit, list mine, read and edit one; the author's `POST /instruments/:slug/updates` in `instrument-updates.controller.ts`, S05.1; the author's `POST /instruments/:slug/deletion-request` in `deletion-requests.controller.ts` and `deletion-requests.service.ts`, S05.4), `review` (the admin's queue, preview, approval and rejection; deleting a published page with `DELETE /admin/instruments/:slug` in `admin-instruments.controller.ts` and `instrument-deletion.service.ts`, S05.3, with `Photo` in its `forFeature`; the admin's deletion requests in `admin-deletion-requests.controller.ts` and `deletion-requests-review.service.ts`, S05.4), `instruments` (the entities `Instrument`, `InstrumentRevision`, `RevisionHazard`, `RevisionProtectiveEquipment` and `DeletionRequest`, the shared content and display mappers, `slugify`, the public `GET /instruments/:slug`, and the public search `GET /instruments` (`PublishedInstrumentsQuery.search` with `like-pattern.ts` and the five filters, S06.1, S06.2; `LabRoom` is in its `forFeature` for the room-id check); exports `PublishedInstrumentsQuery`, the only public read of page content (design doc I1), and imports no feature module), `assistant` (the public `POST /assistant/ask`, S07.1: `AssistantService` runs the tool loop against the `LlmProvider` behind the `LLM_PROVIDER` token, chosen from `AI_PROVIDER` by a factory: `FakeLlmProvider` for `fake`, `OpenAiCompatibleProvider` (Node's `fetch`, no SDK, E07-D4) for `openai-compatible`, S07.4; rounds 1–3 offer all three tools, a 4th call forces `give_answer` (E07-D2), and a provider refusal for "no tool call" brings that forced call forward; `AssistantTools` reads only through `PublishedInstrumentsQuery` (`searchText`, `findBySlug`, E07-D1); before the model is called, `AssistantUsageService.reserve` counts the question in `assistant_usage` with one atomic upsert (design doc I10, E07-D5; `forFeature([AssistantUsage])`, the hour from the pure `hour-bucket.ts`), up to `AI_HOURLY_LIMIT` a UTC hour, S07.3; one `AI_TIMEOUT_MS` deadline covers every model call of a question; every model failure is an `LlmUnavailableError` with its kind (`error`, `rate-limit`, `timeout`, `bad-response`, `no-tool-call`), answered like a full hour with 429 `ASSISTANT_BUSY`; imports `InstrumentsModule`; stores nothing of the question or the answer, only the hour's count). `SubmissionsModule` and `ReviewModule` register the instrument entities they write with `TypeOrmModule.forFeature`.

**Photos:** `sharp` (native; its build is approved in `allowBuilds:` of `pnpm-workspace.yaml`) reads the format from the bytes and re-encodes every upload (E03-D8). The upload comes through Nest's `FileInterceptor` (multer from `@nestjs/platform-express`, files kept in memory; `@types/multer` for the types), with `photo-upload-errors.interceptor.ts` listed before it to give multer's errors the contract's codes.

All tests live in `test/`. There are no test files in `src/` or `scripts/`.

## Coding rules

- **One module per feature.** A module exports only the services other modules need. No circular imports, no `forwardRef`.
- **Controllers are thin:** parse the input, call one service method, return its result. They never touch a repository or contain a rule.
- **Services hold the rules.** Inject dependencies through the constructor as `private readonly`. Inject repositories with `@InjectRepository(Entity)`.
- **Input:** every body, param and query is parsed with a shared Zod schema through `new ZodValidationPipe(schema)`. No class-validator, no hand-written checks.
- **Output:** map entities to the shared response schema with a `to<Name>Response()` function. Never return an entity.
- **Access:** every route, or its controller, declares who may call it with one decorator from `src/common/access.ts`: `@Public()`, `@SignedIn()`, `@Contributor()` or `@Admin()`. A route that reads or changes unpublished content for its owner (`GET`/`PUT /submissions/:id`, `GET /photos/:id`) is `@Public()` at the guard, and its service answers the same 404 `NOT_FOUND` to every caller it doesn't allow (E03-D4). The global `AccessGuard` refuses anything without one (403); the global `RequestOriginGuard` runs first on every POST, PUT, PATCH and DELETE. Read the caller with `@CurrentUser()`.
- **Transactions:** a change that touches several rows runs inside `dataSource.transaction(async (manager) => …)`, using `manager` for every query in it.
- **Errors:** throw `AppException(status, code, message)` with an `ErrorCode` from `packages/shared/src/errors.ts`. Never throw a plain `Error` or string for a client error. Never swallow an error in an empty `catch`.
- **Configuration:** only through the injected `APP_CONFIG` (`src/common/config.ts`), never `process.env`. Every setting is validated there and listed in `.env.example` (design doc §10). The first admin comes from `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_PASSWORD` and `BOOTSTRAP_ADMIN_NAME`: **all three or none** (a partial set stops the start-up; none and no admin only logs a warning). No other names are read, so older `SEED_ADMIN_*` lines in a `.env` do nothing. The assistant's model: `AI_PROVIDER` is `fake` (the default) or `openai-compatible`; `openai-compatible` needs `AI_API_KEY` (empty or only spaces counts as unset); `NODE_ENV=production` refuses `fake` and an unset `AI_PROVIDER`. Each refusal is one line naming the setting, never its value. The key lives only in `.env` or the host's settings: `.env.example` keeps `AI_API_KEY` empty, and no key is ever written in the repository, a log, an error or a response. The integration tests and `e2e/test-env.ts` force `AI_PROVIDER=fake`; only `pnpm qa:serve:ai` and `pnpm eval:assistant` use the real model (E07-D6).
- **Logging:** `private readonly logger = new Logger(<Class>.name)`. No `console.log`. Never log passwords, tokens or personal data. The assistant never logs a question or an answer; a provider's non-2xx reply logs only its status and its error's `type`, `code` and `message` on one line, at most 300 characters, with the key masked (never the request, `failed_generation` or the key).
- **Queries:** no query inside a loop; load related rows with a join. A column used in `WHERE` gets an index in the migration, unless the epic's design records an exception (E02: `users.role`, `users.status`; E06-D2: no index for search's `ILIKE` and filter columns; E07-D3: no `search_vector` column or full-text index, the assistant's `searchText` builds its document per query).
- **Entities:** UUID primary keys, snake_case column names, `created_at` and `updated_at` columns. Exception (E03 design "Data"): `revision_hazards` and `revision_protective_equipment` have composite keys and no id or timestamps, because they are replaced with their revision. Exception (E07 design "Data models"): `assistant_usage` is keyed by its hour (`hour_bucket`, the UTC hour start) and has no `id`. Build CHECKs on fixed lists from the shared constants with `sqlList` and `valuesOf` from `src/db/sql-list.ts`, and keep the constraint names identical in the entity and the migration.
- **TypeScript:** no `any`; use the types from `@labsafe/shared`. `async`/`await` everywhere; no promise left unawaited.
- **Files:** `<name>.<kind>.ts` in kebab case; one class per file.

## Database

- **Migrations:** change the entities, then `pnpm --filter @labsafe/api db:generate src/db/migrations/<Name>`. It needs the development database up to date and the user's approval. Read every line, check that `down` undoes it, and add it to `ALL_MIGRATIONS` in `src/db/migrations/index.ts`. The user approves the file before `pnpm db:migrate` runs it.
- Never `synchronize`. Never edit a migration that is already on `master`.
- Deleting data only on `labsafe_test`, through `prepare-test-db` or `resetTables()`, which both check the guard in `scripts/test-db-guard.ts`.

## Tests

- **Unit tests** (`test/unit/`): no database.
- **Integration tests** (`test/*.int.test.ts`): the real app from `createTestApp(env, extraControllers)` with Supertest. `test/setup-file.ts` empties the tables before each file. Create accounts and sessions with `test/auth-helpers.ts` (one precomputed password hash, so no test pays for scrypt per user), and pages with `test/page-helpers.ts` (`validPage`, `insertPhoto`, `firstLabRoomId`, and `publishPage(app, author, adminCookie, overrides)`, which publishes a page through the real submit and approve routes and returns the revision, instrument, slug and photo ids). Test images are built with `sharp` in the test, not stored on disk. The tests do not read `.env`.
- **Titles** start with the story and acceptance criterion: `it('S02.1 AC2 refuses a non-admin with 403', …)`. E01's tests keep their `TC-…` titles.
- **Every endpoint:** a successful call, an invalid input, and a 401 or 403 for each role that must be refused.

## Commands

- `pnpm --filter @labsafe/api test`: unit tests.
- `pnpm test:int`: integration tests.
- `pnpm verify`: everything; must pass before a ticket is done.
