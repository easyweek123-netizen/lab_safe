import {
  DeletionRequest,
  DeletionRequestReview,
  ErrorResponse,
  MySubmissions,
  PublishedSafetyPage,
  REVIEW_NOTE_MAX,
  ReviewDecision,
  ReviewQueue,
} from '@labsafe/shared';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createSignedInUser } from './auth-helpers';
import { createTestApp, resetTables } from './helpers';
import { publishPage, type PublishedPage } from './page-helpers';

type SignedIn = { id: string; cookie: string };

const UNKNOWN_ID = '5c1f3d2e-8b7a-4c6d-9e0f-1a2b3c4d5e6f';
const ADMIN_NOTE = 'The evaporator is still in room 2.\nAsk the lab manager first.';
const ALREADY_REVIEWED = 'This request has already been reviewed.';

describe('/api/admin/deletion-requests/:id', () => {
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

  async function requestDeletion(): Promise<DeletionRequest> {
    const response = await http()
      .post(`/api/instruments/${page.slug}/deletion-request`)
      .set('Content-Type', 'application/json')
      .set('Cookie', author.cookie);
    expect(response.status).toBe(201);
    return DeletionRequest.parse(response.body);
  }

  function read(cookie: string | undefined, id: string): request.Test {
    const call = http().get(`/api/admin/deletion-requests/${id}`);
    return cookie ? call.set('Cookie', cookie) : call;
  }

  function reject(cookie: string | undefined, id: string, body: unknown): request.Test {
    const call = http()
      .post(`/api/admin/deletion-requests/${id}/reject`)
      .send(body as object);
    return cookie ? call.set('Cookie', cookie) : call;
  }

  function queue(cookie: string | undefined): request.Test {
    const call = http().get('/api/admin/review-queue');
    return cookie ? call.set('Cookie', cookie) : call;
  }

  async function storedRequests(): Promise<Array<Record<string, unknown>>> {
    return (await dataSource.query(
      `SELECT id, instrument_id, requested_by, requested_at, status, reviewed_by, reviewed_at,
              review_note, updated_at
         FROM deletion_requests ORDER BY id`,
    )) as Array<Record<string, unknown>>;
  }

  function expectError(response: request.Response, status: number, code: string): ErrorResponse {
    expect(response.status).toBe(status);
    const body = ErrorResponse.parse(response.body);
    expect(body.code).toBe(code);
    return body;
  }

  async function liveRow() {
    const response = await http().get('/api/submissions/mine').set('Cookie', author.cookie);
    expect(response.status).toBe(200);
    return MySubmissions.parse(response.body).submissions.find(
      (item) => item.id === page.revisionId,
    );
  }

  describe('GET /api/admin/deletion-requests/:id', () => {
    it('S05.4 AC4 answers DeletionRequestReview with the requester and the live page exactly as the public sees it', async () => {
      const created = await requestDeletion();
      const publicResponse = await http().get(`/api/instruments/${page.slug}`);
      expect(publicResponse.status).toBe(200);
      const published = PublishedSafetyPage.parse(publicResponse.body);

      const response = await read(admin.cookie, created.id);

      expect(response.status).toBe(200);
      const body = DeletionRequestReview.parse(response.body);
      expect(body).toEqual({
        id: created.id,
        status: 'PENDING',
        requestedAt: created.requestedAt,
        requestedBy: { id: author.id, name: 'Ada Author' },
        slug: 'rotary-evaporator',
        page: published.page,
      });
      expect(body.page.lastApproved).not.toBeNull();
      expect(Object.keys(response.body as object).sort()).toEqual(
        ['id', 'page', 'requestedAt', 'requestedBy', 'slug', 'status'].sort(),
      );
      expect(JSON.stringify(response.body)).not.toContain('author@lab.test');
    });

    it('S05.4 AC4 answers a rejected request with status REJECTED and no note', async () => {
      const created = await requestDeletion();
      expect((await reject(admin.cookie, created.id, { note: ADMIN_NOTE })).status).toBe(200);

      const response = await read(admin.cookie, created.id);

      expect(response.status).toBe(200);
      expect(DeletionRequestReview.parse(response.body).status).toBe('REJECTED');
      expect(JSON.stringify(response.body)).not.toContain('Ask the lab manager');
    });
  });

  describe('POST /api/admin/deletion-requests/:id/reject', () => {
    it("S05.4 AC5 rejects with the note: 200 ReviewDecision, the page stays public, the note in the author's row", async () => {
      const created = await requestDeletion();
      const before = await http().get(`/api/instruments/${page.slug}`);

      const response = await reject(admin.cookie, created.id, { note: `  ${ADMIN_NOTE}  ` });

      expect(response.status).toBe(200);
      expect(ReviewDecision.parse(response.body)).toEqual({
        id: created.id,
        status: 'REJECTED',
        slug: null,
      });
      const [row] = await storedRequests();
      expect(row).toMatchObject({
        status: 'REJECTED',
        reviewed_by: admin.id,
        review_note: ADMIN_NOTE,
      });
      expect(row!.reviewed_at).toBeInstanceOf(Date);

      const after = await http().get(`/api/instruments/${page.slug}`);
      expect(after.status).toBe(200);
      expect(after.text).toBe(before.text);

      const live = await liveRow();
      expect(live?.livePage?.deletionRequest).toEqual({
        status: 'REJECTED',
        reviewNote: ADMIN_NOTE,
      });
    });

    it('S05.4 AC5 removes the rejected request from the queue', async () => {
      const created = await requestDeletion();
      expect((await reject(admin.cookie, created.id, { note: ADMIN_NOTE })).status).toBe(200);

      const response = await queue(admin.cookie);

      expect(response.status).toBe(200);
      expect(ReviewQueue.parse(response.body).items).toEqual([]);
    });

    it(`S05.4 AC5 refuses deciding twice with 409 ALREADY_REVIEWED "${ALREADY_REVIEWED}", nothing changed`, async () => {
      const created = await requestDeletion();
      expect((await reject(admin.cookie, created.id, { note: ADMIN_NOTE })).status).toBe(200);
      const before = await storedRequests();

      const response = await reject(admin.cookie, created.id, { note: 'Another note.' });

      expect(expectError(response, 409, 'ALREADY_REVIEWED').message).toBe(ALREADY_REVIEWED);
      expect(await storedRequests()).toEqual(before);
    });

    it('S05.4 AC5 of two rejects at the same moment one gets 200 and the other 409', async () => {
      const created = await requestDeletion();

      const responses = await Promise.all([
        reject(admin.cookie, created.id, { note: 'First note.' }),
        reject(admin.cookie, created.id, { note: 'Second note.' }),
      ]);

      expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
    });

    it('S05.4 AC5 refuses an empty note and a note over 1000 characters with 400, nothing changed', async () => {
      const created = await requestDeletion();
      const before = await storedRequests();

      for (const body of [
        {},
        { note: '' },
        { note: '   ' },
        { note: 'x'.repeat(REVIEW_NOTE_MAX + 1) },
      ]) {
        const response = await reject(admin.cookie, created.id, body);
        expectError(response, 400, 'VALIDATION_FAILED');
      }
      expect(await storedRequests()).toEqual(before);
    });

    it('S05.4 AC5 accepts a note of exactly 1000 characters', async () => {
      const created = await requestDeletion();

      const response = await reject(admin.cookie, created.id, {
        note: 'x'.repeat(REVIEW_NOTE_MAX),
      });

      expect(response.status).toBe(200);
    });

    it('S05.4 AC5 refuses a foreign Origin with 403 before any change', async () => {
      const created = await requestDeletion();
      const before = await storedRequests();

      const response = await reject(admin.cookie, created.id, { note: ADMIN_NOTE }).set(
        'Origin',
        'https://evil.example',
      );

      expectError(response, 403, 'FORBIDDEN');
      expect(await storedRequests()).toEqual(before);
    });
  });

  describe('re-request and delete', () => {
    it('S05.4 AC6 a re-request after a rejection is back in the queue at the new date, on the same row', async () => {
      const created = await requestDeletion();
      expect((await reject(admin.cookie, created.id, { note: ADMIN_NOTE })).status).toBe(200);

      const again = await requestDeletion();

      expect(again.id).toBe(created.id);
      const items = ReviewQueue.parse((await queue(admin.cookie)).body).items;
      expect(items).toEqual([
        {
          id: created.id,
          name: 'Rotary evaporator',
          kind: 'DELETION_REQUEST',
          submittedBy: { id: author.id, name: 'Ada Author' },
          submittedAt: again.requestedAt,
        },
      ]);
      const review = DeletionRequestReview.parse((await read(admin.cookie, created.id)).body);
      expect(review.status).toBe('PENDING');
      expect(review.requestedAt).toBe(again.requestedAt);
    });

    it("S05.4 AC6 deleting the page removes the request: gone from the queue and the author's list, GET 404", async () => {
      const created = await requestDeletion();

      const deleted = await http()
        .delete(`/api/admin/instruments/${page.slug}`)
        .set('Cookie', admin.cookie)
        .set('Content-Type', 'application/json');
      expect(deleted.status).toBe(200);

      expect(await storedRequests()).toEqual([]);
      expect(ReviewQueue.parse((await queue(admin.cookie)).body).items).toEqual([]);
      expect(await liveRow()).toBeUndefined();
      expectError(await read(admin.cookie, created.id), 404, 'NOT_FOUND');
      expectError(await reject(admin.cookie, created.id, { note: ADMIN_NOTE }), 404, 'NOT_FOUND');
    });
  });

  describe('who may call', () => {
    it('S05.4 AC8 refuses an anonymous caller with 401 on the queue, the read and the reject, nothing changed', async () => {
      const created = await requestDeletion();
      const before = await storedRequests();

      for (const response of [
        await queue(undefined),
        await read(undefined, created.id),
        await reject(undefined, created.id, { note: ADMIN_NOTE }),
      ]) {
        expectError(response, 401, 'UNAUTHENTICATED');
        expect(JSON.stringify(response.body)).not.toContain('Rotary evaporator');
      }
      expect(await storedRequests()).toEqual(before);
    });

    it("S05.4 AC8 refuses pending, rejected, a contributor and the request's author with 403, nothing changed", async () => {
      const created = await requestDeletion();
      const before = await storedRequests();

      for (const user of [pending, rejected, other, author]) {
        for (const response of [
          await queue(user.cookie),
          await read(user.cookie, created.id),
          await reject(user.cookie, created.id, { note: ADMIN_NOTE }),
        ]) {
          expectError(response, 403, 'FORBIDDEN');
          expect(JSON.stringify(response.body)).not.toContain('Rotary evaporator');
        }
      }
      expect(await storedRequests()).toEqual(before);
    });

    it('S05.4 AC8 answers an admin 404 NOT_FOUND for an unknown id on the read and the reject', async () => {
      await requestDeletion();
      const before = await storedRequests();

      expectError(await read(admin.cookie, UNKNOWN_ID), 404, 'NOT_FOUND');
      expectError(await reject(admin.cookie, UNKNOWN_ID, { note: ADMIN_NOTE }), 404, 'NOT_FOUND');
      expect(await storedRequests()).toEqual(before);
    });

    it("S05.4 AC8 answers 404 for a revision's id, which is not a request id", async () => {
      await requestDeletion();

      expectError(await read(admin.cookie, page.revisionId), 404, 'NOT_FOUND');
    });

    it('S05.4 AC8 answers an admin 400 VALIDATION_FAILED for a malformed id on the read and the reject', async () => {
      expectError(await read(admin.cookie, 'not-a-uuid'), 400, 'VALIDATION_FAILED');
      expectError(
        await reject(admin.cookie, 'not-a-uuid', { note: ADMIN_NOTE }),
        400,
        'VALIDATION_FAILED',
      );
    });
  });
});
