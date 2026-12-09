import { ErrorResponse, MySubmissions, ReviewSubmission, Submission } from '@labsafe/shared';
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

const UNKNOWN_ID = '5c1f3d2e-8b7a-4c6d-9e0f-1a2b3c4d5e6f';
const NEW_SAFE_OPERATION = 'Lower the flask only after the rotation has started.';
const LATEST_SAFE_OPERATION = 'Lower the flask slowly, only after the rotation has started.';
const HIJACKED = 'Hijacked safe operation text.';

/** Every row a read or a refused change could touch, in a fixed order, to prove nothing changed. */
interface Stored {
  instruments: Array<Record<string, unknown>>;
  revisions: Array<Record<string, unknown>>;
  hazards: Array<Record<string, unknown>>;
  ppe: Array<Record<string, unknown>>;
}

describe('a pending update stays private (S05.1)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let author: SignedIn;
  let other: SignedIn;
  let admin: SignedIn;
  let pending: SignedIn;
  let rejected: SignedIn;
  let labRoomId: string;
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
    labRoomId = await firstLabRoomId(app);
    page = await publishPage(app, author, admin.cookie);
  });

  const http = () => request(app.getHttpServer());

  function as(call: request.Test, cookie: string | undefined): request.Test {
    return cookie ? call.set('Cookie', cookie) : call;
  }

  const publicPage = (cookie?: string) => as(http().get(`/api/instruments/${page.slug}`), cookie);
  const photo = (id: string, cookie?: string) => as(http().get(`/api/photos/${id}`), cookie);
  const read = (id: string, cookie?: string) => as(http().get(`/api/submissions/${id}`), cookie);
  const preview = (id: string) =>
    http().get(`/api/admin/submissions/${id}`).set('Cookie', admin.cookie);

  function save(id: string, cookie: string | undefined, body: unknown): request.Test {
    return as(http().put(`/api/submissions/${id}`), cookie).send(body as object);
  }

  /** The author's pending update: a new Safe operation text and a new photo of their own. */
  async function suggestPending(): Promise<Submission> {
    const photoId = await insertPhoto(app, author.id);
    const response = await http()
      .post(`/api/instruments/${page.slug}/updates`)
      .set('Cookie', author.cookie)
      .send({ ...validPage({ photoId, labRoomId }), safeOperation: NEW_SAFE_OPERATION });
    expect(response.status).toBe(201);
    return Submission.parse(response.body);
  }

  async function stored(): Promise<Stored> {
    const rows = async (sql: string) => (await dataSource.query(sql)) as Stored['revisions'];
    return {
      instruments: await rows(
        'SELECT id, slug, published_revision_id, created_by, updated_at FROM instruments ORDER BY id',
      ),
      revisions: await rows(
        `SELECT id, instrument_id, kind, status, version, safe_operation, photo_id,
                reviewed_by, reviewed_at, review_note, updated_at
           FROM instrument_revisions ORDER BY id`,
      ),
      hazards: await rows(
        'SELECT revision_id, hazard_type, note FROM revision_hazards ORDER BY revision_id, hazard_type',
      ),
      ppe: await rows(
        `SELECT revision_id, equipment_item, note FROM revision_protective_equipment
          ORDER BY revision_id, equipment_item`,
      ),
    };
  }

  function expectNotFound(response: request.Response): void {
    expect(response.status).toBe(404);
    expect(ErrorResponse.parse(response.body).code).toBe('NOT_FOUND');
  }

  async function liveRow(): Promise<MySubmissions['submissions'][number]> {
    const response = await http().get('/api/submissions/mine').set('Cookie', author.cookie);
    expect(response.status).toBe(200);
    const row = MySubmissions.parse(response.body).submissions.find(
      (item) => item.id === page.revisionId,
    );
    expect(row).toBeDefined();
    return row!;
  }

  describe('changing the open update', () => {
    it("S05.1 AC5 the author's PUT keeps the update PENDING with version + 1 and the same open update on the live row", async () => {
      const update = await suggestPending();
      const openBefore = (await liveRow()).livePage;
      expect(openBefore).toEqual({
        openUpdate: { id: update.id, status: 'PENDING' },
        deletionRequest: null,
      });

      const response = await save(update.id, author.cookie, {
        ...update.content,
        safeOperation: LATEST_SAFE_OPERATION,
      });

      expect(response.status).toBe(200);
      const saved = Submission.parse(response.body);
      expect(saved).toMatchObject({ id: update.id, kind: 'UPDATE', status: 'PENDING' });
      expect(saved.content.safeOperation).toBe(LATEST_SAFE_OPERATION);
      const [row] = (await dataSource.query(
        'SELECT kind, status, version, instrument_id FROM instrument_revisions WHERE id = $1',
        [update.id],
      )) as Array<Record<string, unknown>>;
      expect(row).toEqual({
        kind: 'UPDATE',
        status: 'PENDING',
        version: 2,
        instrument_id: page.instrumentId,
      });
      expect((await liveRow()).livePage).toEqual(openBefore);
    });

    it('S05.1 AC5 the admin preview after the change shows the latest text and version', async () => {
      const update = await suggestPending();
      const saved = await save(update.id, author.cookie, {
        ...update.content,
        safeOperation: LATEST_SAFE_OPERATION,
      });
      expect(saved.status).toBe(200);

      const response = await preview(update.id);

      expect(response.status).toBe(200);
      const body = ReviewSubmission.parse(response.body);
      expect(body).toMatchObject({ id: update.id, kind: 'UPDATE', status: 'PENDING', version: 2 });
      expect(body.page.content.safeOperation).toBe(LATEST_SAFE_OPERATION);
    });

    it('S05.1 AC5 approving with the version seen before the change is 409 SUBMISSION_CHANGED, nothing published', async () => {
      const update = await suggestPending();
      const seen = ReviewSubmission.parse((await preview(update.id)).body);
      expect(seen.version).toBe(1);
      const saved = await save(update.id, author.cookie, {
        ...update.content,
        safeOperation: LATEST_SAFE_OPERATION,
      });
      expect(saved.status).toBe(200);
      const publicBefore = (await publicPage()).text;
      const before = await stored();

      const response = await http()
        .post(`/api/admin/submissions/${update.id}/approve`)
        .set('Cookie', admin.cookie)
        .send({ version: seen.version });

      expect(response.status).toBe(409);
      const error = ErrorResponse.parse(response.body);
      expect(error.code).toBe('SUBMISSION_CHANGED');
      expect(error.message).toBe('This page changed since you opened it. Review it again.');
      expect(await stored()).toEqual(before);
      const instruments = (await dataSource.query(
        'SELECT slug, published_revision_id FROM instruments',
      )) as Array<Record<string, unknown>>;
      expect(instruments).toEqual([{ slug: page.slug, published_revision_id: page.revisionId }]);
      expect((await publicPage()).text).toBe(publicBefore);
    });
  });

  describe('the public page', () => {
    it('S05.1 AC8 gives an anonymous visitor the same body byte for byte, without the new text, and 404 for the new photo', async () => {
      const before = await publicPage();
      expect(before.status).toBe(200);

      const update = await suggestPending();

      const after = await publicPage();
      expect(after.status).toBe(200);
      expect(after.text).toBe(before.text);
      expect(after.text).not.toContain(NEW_SAFE_OPERATION);
      expect(after.text).not.toContain(update.content.photoId);
      expectNotFound(await photo(update.content.photoId));
      expect((await photo(page.photoId)).status).toBe(200);
    });

    it('S05.1 AC8 answers the new photo 404 to a pending, a rejected and a second contributor, like an unknown id', async () => {
      const update = await suggestPending();
      const unknown = await photo(UNKNOWN_ID, admin.cookie);
      expectNotFound(unknown);

      for (const account of [pending, rejected, other]) {
        const response = await photo(update.content.photoId, account.cookie);
        expectNotFound(response);
        expect(response.body).toEqual(unknown.body);
        expect((await publicPage(account.cookie)).text).not.toContain(NEW_SAFE_OPERATION);
      }
    });

    it('S05.1 AC8 serves the new photo to its author and an admin', async () => {
      const update = await suggestPending();

      for (const account of [author, admin]) {
        const response = await photo(update.content.photoId, account.cookie);
        expect(response.status).toBe(200);
        expect(response.headers['content-type']).toMatch(/^image\/jpeg/);
      }
    });
  });

  describe('reading and changing it', () => {
    it('S05.1 AC9 GET /api/submissions/:id gives the update to its author and an admin', async () => {
      const update = await suggestPending();

      for (const account of [author, admin]) {
        const response = await read(update.id, account.cookie);
        expect(response.status).toBe(200);
        expect(Submission.parse(response.body)).toEqual(update);
      }
    });

    it('S05.1 AC9 GET /api/submissions/:id answers anonymous, pending, rejected and a second contributor 404 like an unknown id', async () => {
      const update = await suggestPending();
      const unknown = await read(UNKNOWN_ID, author.cookie);
      expectNotFound(unknown);

      for (const cookie of [undefined, pending.cookie, rejected.cookie, other.cookie]) {
        const response = await read(update.id, cookie);
        expectNotFound(response);
        expect(response.body).toEqual(unknown.body);
      }
    });

    it('S05.1 AC9 PUT /api/submissions/:id lets the author change the update', async () => {
      const update = await suggestPending();

      const response = await save(update.id, author.cookie, {
        ...update.content,
        safeOperation: LATEST_SAFE_OPERATION,
      });

      expect(response.status).toBe(200);
      expect(Submission.parse(response.body).content.safeOperation).toBe(LATEST_SAFE_OPERATION);
    });

    it('S05.1 AC9 PUT /api/submissions/:id answers everyone else, admins included, 404 like an unknown id; nothing changes', async () => {
      const update = await suggestPending();
      const body = { ...update.content, safeOperation: HIJACKED };
      const unknown = await save(UNKNOWN_ID, author.cookie, body);
      expectNotFound(unknown);
      const before = await stored();

      for (const cookie of [
        undefined,
        pending.cookie,
        rejected.cookie,
        other.cookie,
        admin.cookie,
      ]) {
        const response = await save(update.id, cookie, body);
        expectNotFound(response);
        expect(response.body).toEqual(unknown.body);
      }
      expect(await stored()).toEqual(before);
    });
  });
});
