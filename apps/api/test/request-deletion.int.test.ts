import { DeletionRequest, ErrorResponse, MySubmissions, Submission } from '@labsafe/shared';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createSignedInUser } from './auth-helpers';
import { createTestApp, resetTables } from './helpers';
import {
  firstLabRoomId,
  insertPhoto,
  publishPage,
  type PublishedPage,
  validPage,
} from './page-helpers';

type SignedIn = { id: string; cookie: string };

const NOT_AUTHOR = "Only the page's author can request its deletion.";
const ADMIN_MESSAGE = 'Admins delete pages directly.';
const ALREADY_REQUESTED = 'Deletion has already been requested.';
const ADMIN_NOTE = 'The evaporator is still in room 2.\nAsk the lab manager first.';

/** Every row this route could write, in a fixed order, to prove that nothing changed. */
interface Stored {
  instruments: Array<Record<string, unknown>>;
  revisions: Array<Record<string, unknown>>;
  requests: Array<Record<string, unknown>>;
}

describe('POST /api/instruments/:slug/deletion-request', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let author: SignedIn;
  let other: SignedIn;
  let admin: SignedIn;
  let pending: SignedIn;
  let rejected: SignedIn;
  let page: PublishedPage;

  beforeAll(async () => {
    app = await createTestApp({ COOKIE_SECURE: 'false' });
    dataSource = app.get(DataSource);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetTables();
    author = await createSignedInUser(app, {
      name: 'Ada Author',
      email: 'author@lab.test',
      status: 'APPROVED',
    });
    other = await createSignedInUser(app, {
      name: 'Otto Other',
      email: 'other@lab.test',
      status: 'APPROVED',
    });
    admin = await createSignedInUser(app, {
      name: 'Anna Admin',
      email: 'admin@lab.test',
      role: 'ADMIN',
      status: 'APPROVED',
    });
    pending = await createSignedInUser(app, { email: 'pending@lab.test', status: 'PENDING' });
    rejected = await createSignedInUser(app, { email: 'rejected@lab.test', status: 'REJECTED' });
    page = await publishPage(app, author, admin.cookie, { name: 'Rotary evaporator' });
  });

  const http = () => request(app.getHttpServer());

  function requestDeletion(cookie: string | undefined, slug: string): request.Test {
    // No body, but a JSON content type, as the web client sends (`RequestOriginGuard`).
    const call = http()
      .post(`/api/instruments/${slug}/deletion-request`)
      .set('Content-Type', 'application/json');
    return cookie ? call.set('Cookie', cookie) : call;
  }

  async function stored(): Promise<Stored> {
    const rows = async (sql: string) => (await dataSource.query(sql)) as Stored['revisions'];
    return {
      instruments: await rows(
        'SELECT id, slug, published_revision_id, created_by, updated_at FROM instruments ORDER BY id',
      ),
      revisions: await rows(
        `SELECT id, instrument_id, kind, status, version, updated_at
           FROM instrument_revisions ORDER BY id`,
      ),
      requests: await rows(
        `SELECT id, instrument_id, requested_by, requested_at, status, reviewed_by, reviewed_at,
                review_note, updated_at
           FROM deletion_requests ORDER BY id`,
      ),
    };
  }

  function expectError(response: request.Response, status: number, code: string): ErrorResponse {
    expect(response.status).toBe(status);
    const body = ErrorResponse.parse(response.body);
    expect(body.code).toBe(code);
    return body;
  }

  async function requestPending(): Promise<DeletionRequest> {
    const response = await requestDeletion(author.cookie, page.slug);
    expect(response.status).toBe(201);
    return DeletionRequest.parse(response.body);
  }

  /** Rejects the request in the test database, as BE-03's reject will (an admin, a note). */
  async function rejectInDatabase(id: string): Promise<void> {
    await dataSource.query(
      `UPDATE deletion_requests
          SET status = 'REJECTED', reviewed_by = $2, reviewed_at = now(), review_note = $3
        WHERE id = $1`,
      [id, admin.id, ADMIN_NOTE],
    );
  }

  async function liveRow(cookie: string) {
    const response = await http().get('/api/submissions/mine').set('Cookie', cookie);
    expect(response.status).toBe(200);
    return MySubmissions.parse(response.body).submissions.find(
      (item) => item.id === page.revisionId,
    );
  }

  describe('requesting', () => {
    it('S05.4 AC1 stores a pending request: 201 DeletionRequest, and the live row shows it', async () => {
      const before = Date.now();

      const response = await requestDeletion(author.cookie, page.slug);

      expect(response.status).toBe(201);
      const body = DeletionRequest.parse(response.body);
      expect(Object.keys(response.body as object).sort()).toEqual(['id', 'requestedAt', 'status']);
      expect(body.status).toBe('PENDING');
      expect(Date.parse(body.requestedAt)).toBeGreaterThanOrEqual(before - 1000);

      const rows = (await dataSource.query(
        `SELECT id, instrument_id, requested_by, status, reviewed_by, reviewed_at, review_note
           FROM deletion_requests`,
      )) as Array<Record<string, unknown>>;
      expect(rows).toEqual([
        {
          id: body.id,
          instrument_id: page.instrumentId,
          requested_by: author.id,
          status: 'PENDING',
          reviewed_by: null,
          reviewed_at: null,
          review_note: null,
        },
      ]);
      expect((await liveRow(author.cookie))?.livePage?.deletionRequest).toEqual({
        status: 'PENDING',
        reviewNote: null,
      });
    });

    it('S05.4 AC1 never writes the instrument or its revisions', async () => {
      const before = await stored();

      await requestPending();

      const after = await stored();
      expect(after.instruments).toEqual(before.instruments);
      expect(after.revisions).toEqual(before.revisions);
    });

    it('S05.4 AC2 leaves the public page byte for byte the same, and its photo still loads', async () => {
      const publicBefore = await http().get(`/api/instruments/${page.slug}`);
      expect(publicBefore.status).toBe(200);

      await requestPending();

      const publicAfter = await http().get(`/api/instruments/${page.slug}`);
      expect(publicAfter.status).toBe(200);
      expect(publicAfter.text).toBe(publicBefore.text);
      const photo = await http().get(`/api/photos/${page.photoId}`);
      expect(photo.status).toBe(200);
      expect(photo.headers['content-type']).toBe('image/jpeg');
    });

    it('S05.4 AC6 makes a rejected request pending again on the same row, with a new date and no note', async () => {
      const first = await requestPending();
      await rejectInDatabase(first.id);
      expect((await liveRow(author.cookie))?.livePage?.deletionRequest).toEqual({
        status: 'REJECTED',
        reviewNote: ADMIN_NOTE,
      });

      const response = await requestDeletion(author.cookie, page.slug);

      expect(response.status).toBe(201);
      const again = DeletionRequest.parse(response.body);
      expect(again.id).toBe(first.id);
      expect(again.status).toBe('PENDING');
      expect(Date.parse(again.requestedAt)).toBeGreaterThan(Date.parse(first.requestedAt));
      const rows = (await dataSource.query(
        `SELECT id, status, requested_at, reviewed_by, reviewed_at, review_note
           FROM deletion_requests`,
      )) as Array<{ id: string; status: string; requested_at: Date } & Record<string, unknown>>;
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        id: first.id,
        status: 'PENDING',
        reviewed_by: null,
        reviewed_at: null,
        review_note: null,
      });
      expect(rows[0]!.requested_at.toISOString()).toBe(again.requestedAt);
      expect((await liveRow(author.cookie))?.livePage?.deletionRequest).toEqual({
        status: 'PENDING',
        reviewNote: null,
      });
    });
  });

  describe('one pending request', () => {
    it(`S05.4 AC7 refuses a second request while one is pending: 409 DELETION_ALREADY_REQUESTED "${ALREADY_REQUESTED}", nothing stored`, async () => {
      await requestPending();
      const before = await stored();

      const body = expectError(
        await requestDeletion(author.cookie, page.slug),
        409,
        'DELETION_ALREADY_REQUESTED',
      );

      expect(body.message).toBe(ALREADY_REQUESTED);
      expect(await stored()).toEqual(before);
    });

    it('S05.4 AC7 of two requests sent at the same moment stores exactly one: one 201, one 409', async () => {
      const responses = await Promise.all([
        requestDeletion(author.cookie, page.slug),
        requestDeletion(author.cookie, page.slug),
      ]);

      expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
      expectError(
        responses.find((response) => response.status === 409)!,
        409,
        'DELETION_ALREADY_REQUESTED',
      );
      const rows = (await dataSource.query(
        'SELECT status FROM deletion_requests WHERE instrument_id = $1',
        [page.instrumentId],
      )) as Array<{ status: string }>;
      expect(rows).toEqual([{ status: 'PENDING' }]);
    });
  });

  describe('who may request', () => {
    it('S05.4 AC7 refuses an anonymous caller with 401, nothing stored', async () => {
      const before = await stored();

      expectError(await requestDeletion(undefined, page.slug), 401, 'UNAUTHENTICATED');
      expect(await stored()).toEqual(before);
    });

    for (const [label, account] of [
      ['a pending', () => pending],
      ['a rejected', () => rejected],
    ] as const) {
      it(`S05.4 AC7 refuses ${label} account with 403, nothing stored`, async () => {
        const before = await stored();

        expectError(await requestDeletion(account().cookie, page.slug), 403, 'FORBIDDEN');
        expect(await stored()).toEqual(before);
      });
    }

    it(`S05.4 AC7 refuses a second approved contributor with 403 FORBIDDEN "${NOT_AUTHOR}", nothing stored`, async () => {
      const before = await stored();

      const error = expectError(await requestDeletion(other.cookie, page.slug), 403, 'FORBIDDEN');

      expect(error.message).toBe(NOT_AUTHOR);
      expect(await stored()).toEqual(before);
    });

    it(`S05.4 AC7 refuses an admin who posted the page with 403 FORBIDDEN "${ADMIN_MESSAGE}", nothing stored`, async () => {
      const own = await publishPage(app, admin, admin.cookie, { name: 'Centrifuge' });
      const before = await stored();

      const error = expectError(await requestDeletion(admin.cookie, own.slug), 403, 'FORBIDDEN');

      expect(error.message).toBe(ADMIN_MESSAGE);
      expect(await stored()).toEqual(before);
    });

    it('S05.4 AC7 answers 404 NOT_FOUND for an unknown slug, nothing stored', async () => {
      const before = await stored();

      expectError(await requestDeletion(author.cookie, 'no-such-page'), 404, 'NOT_FOUND');
      expect(await stored()).toEqual(before);
    });

    it("S05.4 AC7 answers 404 NOT_FOUND for a pending new page's name, nothing stored", async () => {
      const photoId = await insertPhoto(app, author.id);
      const labRoomId = await firstLabRoomId(app);
      const submitted = await http()
        .post('/api/submissions')
        .set('Cookie', author.cookie)
        .send({ ...validPage({ photoId, labRoomId }), name: 'Fume hood' });
      expect(submitted.status).toBe(201);
      const before = await stored();

      expectError(await requestDeletion(author.cookie, 'fume-hood'), 404, 'NOT_FOUND');
      expect(await stored()).toEqual(before);
    });

    it('S05.4 AC7 refuses a slug over 200 characters with 400 VALIDATION_FAILED, nothing stored', async () => {
      const before = await stored();

      expectError(await requestDeletion(author.cookie, 'a'.repeat(201)), 400, 'VALIDATION_FAILED');
      expect(await stored()).toEqual(before);
    });

    it('S05.4 AC7 refuses a foreign Origin with 403 FORBIDDEN before any change', async () => {
      const before = await stored();

      const response = await requestDeletion(author.cookie, page.slug).set(
        'Origin',
        'https://evil.example',
      );

      expectError(response, 403, 'FORBIDDEN');
      expect(await stored()).toEqual(before);
    });
  });

  describe('with a pending update', () => {
    it('S05.4 AC9 accepts the request; the author still changes the update and the admin still approves it', async () => {
      const labRoomId = await firstLabRoomId(app);
      const photoId = await insertPhoto(app, author.id);
      const content = { ...validPage({ photoId, labRoomId }), name: 'Rotary evaporator' };
      const suggested = await http()
        .post(`/api/instruments/${page.slug}/updates`)
        .set('Cookie', author.cookie)
        .send({ ...content, safeOperation: 'Start the rotation before lowering the flask.' });
      expect(suggested.status).toBe(201);
      const update = Submission.parse(suggested.body);

      await requestPending();

      const changed = await http()
        .put(`/api/submissions/${update.id}`)
        .set('Cookie', author.cookie)
        .send({
          ...content,
          safeOperation: 'Lower the flask only after the rotation has started.',
        });
      expect(changed.status).toBe(200);
      const [revision] = (await dataSource.query(
        'SELECT version, safe_operation FROM instrument_revisions WHERE id = $1',
        [update.id],
      )) as Array<{ version: number; safe_operation: string }>;
      expect(revision).toEqual({
        version: 2,
        safe_operation: 'Lower the flask only after the rotation has started.',
      });

      const approved = await http()
        .post(`/api/admin/submissions/${update.id}/approve`)
        .set('Cookie', admin.cookie)
        .send({ version: 2 });
      expect(approved.status).toBe(200);
      const live = (await dataSource.query(
        'SELECT published_revision_id FROM instruments WHERE id = $1',
        [page.instrumentId],
      )) as Array<{ published_revision_id: string }>;
      expect(live).toEqual([{ published_revision_id: update.id }]);
      const requests = (await dataSource.query(
        'SELECT status FROM deletion_requests WHERE instrument_id = $1',
        [page.instrumentId],
      )) as Array<{ status: string }>;
      expect(requests).toEqual([{ status: 'PENDING' }]);
    });

    it('S05.4 AC9 the admin can still reject the update while the request is pending', async () => {
      const labRoomId = await firstLabRoomId(app);
      const photoId = await insertPhoto(app, author.id);
      const suggested = await http()
        .post(`/api/instruments/${page.slug}/updates`)
        .set('Cookie', author.cookie)
        .send({ ...validPage({ photoId, labRoomId }), name: 'Rotary evaporator' });
      expect(suggested.status).toBe(201);
      const update = Submission.parse(suggested.body);
      await requestPending();

      const rejection = await http()
        .post(`/api/admin/submissions/${update.id}/reject`)
        .set('Cookie', admin.cookie)
        .send({ note: 'The vacuum step is missing.' });

      expect(rejection.status).toBe(200);
    });
  });
});
