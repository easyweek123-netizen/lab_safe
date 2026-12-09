import { ErrorResponse, MySubmissions, Submission } from '@labsafe/shared';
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

const UNKNOWN_ROOM_ID = '5c1f3d2e-8b7a-4c6d-9e0f-1a2b3c4d5e6f';
const NOT_AUTHOR = "Only the page's author can suggest an update.";
const PENDING_MESSAGE = 'An update is awaiting review.';
const REJECTED_MESSAGE = 'An update of this page was rejected. Fix it from My submissions.';
const NEW_SAFE_OPERATION = 'Lower the flask only after the rotation has started.';

/** Every row this route could write, in a fixed order, to prove that nothing changed. */
interface Stored {
  instruments: Array<Record<string, unknown>>;
  revisions: Array<Record<string, unknown>>;
  hazards: Array<Record<string, unknown>>;
  ppe: Array<Record<string, unknown>>;
}

describe('POST /api/instruments/:slug/updates', () => {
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

  function suggest(cookie: string | undefined, slug: string, body: unknown): request.Test {
    const call = http().post(`/api/instruments/${slug}/updates`);
    return (cookie ? call.set('Cookie', cookie) : call).send(body as object);
  }

  /** The live page with a new Safe operation text and a new photo of `user`'s own. */
  async function updateBody(user: SignedIn): Promise<ReturnType<typeof validPage>> {
    const photoId = await insertPhoto(app, user.id);
    return { ...validPage({ photoId, labRoomId }), safeOperation: NEW_SAFE_OPERATION };
  }

  async function stored(): Promise<Stored> {
    const rows = async (sql: string) => (await dataSource.query(sql)) as Stored['revisions'];
    return {
      instruments: await rows(
        'SELECT id, slug, published_revision_id, created_by, updated_at FROM instruments ORDER BY id',
      ),
      revisions: await rows(
        `SELECT id, instrument_id, kind, status, version, safe_operation, photo_id, updated_at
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

  function expectError(response: request.Response, status: number, code: string): ErrorResponse {
    expect(response.status).toBe(status);
    const body = ErrorResponse.parse(response.body);
    expect(body.code).toBe(code);
    return body;
  }

  /** Stores a pending update of the page as its author and returns it. */
  async function suggestPending(): Promise<Submission> {
    const response = await suggest(author.cookie, page.slug, await updateBody(author));
    expect(response.status).toBe(201);
    return Submission.parse(response.body);
  }

  describe('suggesting', () => {
    it('S05.1 AC3 stores a pending UPDATE of the same instrument: 201 Submission, slug and live pointer unchanged', async () => {
      const body = await updateBody(author);
      const before = Date.now();

      const response = await suggest(author.cookie, page.slug, body);

      expect(response.status).toBe(201);
      const submission = Submission.parse(response.body);
      expect(submission).toMatchObject({
        kind: 'UPDATE',
        status: 'PENDING',
        submittedBy: { id: author.id, name: 'Ada Author' },
        slug: null,
        reviewNote: null,
        content: body,
      });
      expect(submission.id).not.toBe(page.revisionId);
      expect(Date.parse(submission.submittedAt)).toBeGreaterThanOrEqual(before - 1000);

      const [revision] = (await dataSource.query(
        `SELECT instrument_id, kind, status, version, submitted_by, safe_operation, photo_id,
                reviewed_by, reviewed_at, review_note
           FROM instrument_revisions WHERE id = $1`,
        [submission.id],
      )) as Array<Record<string, unknown>>;
      expect(revision).toEqual({
        instrument_id: page.instrumentId,
        kind: 'UPDATE',
        status: 'PENDING',
        version: 1,
        submitted_by: author.id,
        safe_operation: NEW_SAFE_OPERATION,
        photo_id: body.photoId,
        reviewed_by: null,
        reviewed_at: null,
        review_note: null,
      });
      const instruments = (await dataSource.query(
        'SELECT id, slug, published_revision_id FROM instruments',
      )) as Array<Record<string, unknown>>;
      expect(instruments).toEqual([
        { id: page.instrumentId, slug: page.slug, published_revision_id: page.revisionId },
      ]);
      const hazards = (await dataSource.query(
        'SELECT hazard_type FROM revision_hazards WHERE revision_id = $1 ORDER BY hazard_type',
        [submission.id],
      )) as Array<{ hazard_type: string }>;
      expect(hazards.map((row) => row.hazard_type)).toEqual(['CHEMICAL_EXPOSURE', 'HOT_SURFACE']);
    });

    it('S05.1 AC3 accepts an update that keeps the live photo', async () => {
      const response = await suggest(author.cookie, page.slug, {
        ...validPage({ photoId: page.photoId, labRoomId }),
        safeOperation: NEW_SAFE_OPERATION,
      });

      expect(response.status).toBe(201);
      expect(Submission.parse(response.body).content.photoId).toBe(page.photoId);
    });

    it('S05.1 AC3 lists the update in My submissions as an UPDATE, pending, and as the open update of the live row', async () => {
      const submission = await suggestPending();

      const response = await http().get('/api/submissions/mine').set('Cookie', author.cookie);

      expect(response.status).toBe(200);
      const items = MySubmissions.parse(response.body).submissions;
      expect(items.find((item) => item.id === submission.id)).toMatchObject({
        kind: 'UPDATE',
        status: 'PENDING',
        livePage: null,
      });
      expect(items.find((item) => item.id === page.revisionId)).toMatchObject({
        livePage: { openUpdate: { id: submission.id, status: 'PENDING' } },
      });
    });

    it('S05.1 AC3 lets an admin who posted the page suggest an update of it', async () => {
      const own = await publishPage(app, admin, admin.cookie, { name: 'Centrifuge' });

      const response = await suggest(admin.cookie, own.slug, await updateBody(admin));

      expect(response.status).toBe(201);
      expect(Submission.parse(response.body)).toMatchObject({
        kind: 'UPDATE',
        status: 'PENDING',
        submittedBy: { id: admin.id },
      });
    });
  });

  describe('invalid content', () => {
    it('S05.1 AC4 refuses a cleared required field with 400 VALIDATION_FAILED naming it, nothing stored', async () => {
      const before = await stored();

      const response = await suggest(author.cookie, page.slug, {
        ...(await updateBody(author)),
        safeOperation: '   ',
      });

      const body = expectError(response, 400, 'VALIDATION_FAILED');
      expect(body.fields?.map((field) => field.path)).toEqual(['safeOperation']);
      expect(await stored()).toEqual(before);
    });

    it('S05.1 AC4 refuses a broken cross-field rule of S03.1 with the same fields, nothing stored', async () => {
      const before = await stored();

      const response = await suggest(author.cookie, page.slug, {
        ...(await updateBody(author)),
        trainingGivenBy: null,
        noSignificantHazards: true,
      });

      const body = expectError(response, 400, 'VALIDATION_FAILED');
      expect(body.fields?.map((field) => field.path).sort()).toEqual([
        'noSignificantHazards',
        'trainingGivenBy',
      ]);
      expect(await stored()).toEqual(before);
    });

    it("S05.1 AC4 refuses someone else's photo and an unknown lab room together on photoId and labRoomId, nothing stored", async () => {
      const othersPhoto = await insertPhoto(app, other.id);
      const before = await stored();

      const response = await suggest(author.cookie, page.slug, {
        ...validPage({ photoId: othersPhoto, labRoomId: UNKNOWN_ROOM_ID }),
        safeOperation: NEW_SAFE_OPERATION,
      });

      const body = expectError(response, 400, 'VALIDATION_FAILED');
      expect(body.fields?.map((field) => field.path).sort()).toEqual(['labRoomId', 'photoId']);
      expect(await stored()).toEqual(before);
    });
  });

  describe('one open update', () => {
    it('S05.1 AC6 refuses a second update while one is pending: 409 UPDATE_IN_PROGRESS, nothing stored', async () => {
      await suggestPending();
      const before = await stored();

      const response = await suggest(author.cookie, page.slug, await updateBody(author));

      const body = expectError(response, 409, 'UPDATE_IN_PROGRESS');
      expect(body.message).toBe(PENDING_MESSAGE);
      expect(await stored()).toEqual(before);
    });

    it('S05.1 AC6 refuses a second update while one is rejected: 409 UPDATE_IN_PROGRESS, nothing stored', async () => {
      const open = await suggestPending();
      const rejection = await http()
        .post(`/api/admin/submissions/${open.id}/reject`)
        .set('Cookie', admin.cookie)
        .send({ note: 'The vacuum step is missing.' });
      expect(rejection.status).toBe(200);
      const before = await stored();

      const response = await suggest(author.cookie, page.slug, await updateBody(author));

      const body = expectError(response, 409, 'UPDATE_IN_PROGRESS');
      expect(body.message).toBe(REJECTED_MESSAGE);
      expect(await stored()).toEqual(before);
    });

    it('S05.1 AC6 of two updates sent at the same moment stores exactly one: one 201, one 409', async () => {
      const first = await updateBody(author);
      const second = await updateBody(author);

      const responses = await Promise.all([
        suggest(author.cookie, page.slug, first),
        suggest(author.cookie, page.slug, second),
      ]);

      expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
      const conflict = responses.find((response) => response.status === 409)!;
      expectError(conflict, 409, 'UPDATE_IN_PROGRESS');
      const open = (await dataSource.query(
        `SELECT count(*)::int AS count FROM instrument_revisions
          WHERE instrument_id = $1 AND kind = 'UPDATE' AND status IN ('PENDING', 'REJECTED')`,
        [page.instrumentId],
      )) as Array<{ count: number }>;
      expect(open[0]!.count).toBe(1);
    });
  });

  describe('who may suggest', () => {
    it('S05.1 AC7 refuses an anonymous caller with 401, nothing stored', async () => {
      const body = await updateBody(author);
      const before = await stored();

      expectError(await suggest(undefined, page.slug, body), 401, 'UNAUTHENTICATED');
      expect(await stored()).toEqual(before);
    });

    for (const [label, account] of [
      ['a pending', () => pending],
      ['a rejected', () => rejected],
    ] as const) {
      it(`S05.1 AC7 refuses ${label} account with 403, nothing stored`, async () => {
        const body = await updateBody(account());
        const before = await stored();

        expectError(await suggest(account().cookie, page.slug, body), 403, 'FORBIDDEN');
        expect(await stored()).toEqual(before);
      });
    }

    for (const [label, account] of [
      ['a second approved contributor', () => other],
      ["an admin who didn't post the page", () => admin],
    ] as const) {
      it(`S05.1 AC7 refuses ${label} with 403 FORBIDDEN "${NOT_AUTHOR}", nothing stored`, async () => {
        const body = await updateBody(account());
        const before = await stored();

        const error = expectError(
          await suggest(account().cookie, page.slug, body),
          403,
          'FORBIDDEN',
        );
        expect(error.message).toBe(NOT_AUTHOR);
        expect(await stored()).toEqual(before);
      });
    }

    it('S05.1 AC7 answers 404 NOT_FOUND for an unknown slug, nothing stored', async () => {
      const body = await updateBody(author);
      const before = await stored();

      expectError(await suggest(author.cookie, 'no-such-page', body), 404, 'NOT_FOUND');
      expect(await stored()).toEqual(before);
    });

    it("S05.1 AC7 answers 404 NOT_FOUND for a pending new page's name, nothing stored", async () => {
      const photoId = await insertPhoto(app, author.id);
      const submitted = await http()
        .post('/api/submissions')
        .set('Cookie', author.cookie)
        .send({ ...validPage({ photoId, labRoomId }), name: 'Centrifuge' });
      expect(submitted.status).toBe(201);
      const body = await updateBody(author);
      const before = await stored();

      expectError(await suggest(author.cookie, 'centrifuge', body), 404, 'NOT_FOUND');
      expect(await stored()).toEqual(before);
    });

    it('S05.1 AC7 refuses a slug over 200 characters with 400 VALIDATION_FAILED, nothing stored', async () => {
      const body = await updateBody(author);
      const before = await stored();

      expectError(await suggest(author.cookie, 'a'.repeat(201), body), 400, 'VALIDATION_FAILED');
      expect(await stored()).toEqual(before);
    });

    it('S05.1 AC7 refuses a foreign Origin with 403 FORBIDDEN before any change', async () => {
      const body = await updateBody(author);
      const before = await stored();

      const response = await suggest(author.cookie, page.slug, body).set(
        'Origin',
        'https://evil.example',
      );

      expectError(response, 403, 'FORBIDDEN');
      expect(await stored()).toEqual(before);
    });
  });
});
