import {
  DeletedInstrument,
  ErrorResponse,
  MySubmissions,
  PublishedSafetyPage,
  ReviewQueue,
  ReviewSubmission,
  Submission,
} from '@labsafe/shared';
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

const NEW_SAFE_OPERATION = 'Lower the flask only after the rotation has started.';
const NEW_NAME = 'Rotary evaporator R-300';

/** Every row a delete could touch, in a fixed order, to prove what is gone and what stays. */
interface Stored {
  instruments: Array<Record<string, unknown>>;
  revisions: Array<Record<string, unknown>>;
  hazards: Array<Record<string, unknown>>;
  ppe: Array<Record<string, unknown>>;
  photos: Array<Record<string, unknown>>;
}

describe('deleting a published page (S05.3)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let author: SignedIn;
  let other: SignedIn;
  let admin: SignedIn;
  let secondAdmin: SignedIn;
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
    secondAdmin = await createSignedInUser(app, {
      name: 'Bert Admin',
      email: 'admin2@lab.test',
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

  const remove = (slug: string = page.slug, cookie: string | undefined = admin.cookie) =>
    // JSON, as the web's `apiSend` sends it, so the origin check passes.
    as(http().delete(`/api/admin/instruments/${slug}`), cookie).set(
      'Content-Type',
      'application/json',
    );
  const publicPage = (slug: string = page.slug, cookie?: string) =>
    as(http().get(`/api/instruments/${slug}`), cookie);
  const photo = (id: string, cookie?: string) => as(http().get(`/api/photos/${id}`), cookie);
  const read = (id: string, cookie?: string) => as(http().get(`/api/submissions/${id}`), cookie);
  const preview = (id: string, cookie: string | undefined = admin.cookie) =>
    as(http().get(`/api/admin/submissions/${id}`), cookie);

  function save(id: string, cookie: string | undefined, body: unknown): request.Test {
    return as(http().put(`/api/submissions/${id}`), cookie).send(body as object);
  }

  function approve(id: string, version: number, cookie: string | undefined = admin.cookie) {
    return as(http().post(`/api/admin/submissions/${id}/approve`), cookie).send({ version });
  }

  function reject(id: string, note: string, cookie: string | undefined = admin.cookie) {
    return as(http().post(`/api/admin/submissions/${id}/reject`), cookie).send({ note });
  }

  /** The author's update of `page` with a new photo of their own. */
  async function suggest(overrides: Record<string, unknown> = {}): Promise<Submission> {
    const photoId = await insertPhoto(app, author.id);
    const response = await http()
      .post(`/api/instruments/${page.slug}/updates`)
      .set('Cookie', author.cookie)
      .send({
        ...validPage({ photoId, labRoomId }),
        safeOperation: NEW_SAFE_OPERATION,
        ...overrides,
      });
    expect(response.status).toBe(201);
    return Submission.parse(response.body);
  }

  /** A pending new page by `user`, with a photo of their own (or `photoId`). */
  async function submitNew(
    user: SignedIn,
    overrides: Record<string, unknown> = {},
  ): Promise<Submission> {
    const photoId = await insertPhoto(app, user.id);
    const response = await http()
      .post('/api/submissions')
      .set('Cookie', user.cookie)
      .send({ ...validPage({ photoId, labRoomId }), ...overrides });
    expect(response.status).toBe(201);
    return Submission.parse(response.body);
  }

  /**
   * The page with a history: an approved update `older` (so the first photo is an older approved
   * photo), then a pending update `update` with a third photo.
   */
  async function pageWithHistory(): Promise<{ older: Submission; update: Submission }> {
    const older = await suggest({ name: NEW_NAME });
    expect((await approve(older.id, 1)).status).toBe(200);
    const update = await suggest();
    return { older, update };
  }

  async function stored(): Promise<Stored> {
    const rows = async (sql: string) => (await dataSource.query(sql)) as Stored['revisions'];
    return {
      instruments: await rows(
        'SELECT id, slug, published_revision_id, created_by, updated_at FROM instruments ORDER BY id',
      ),
      revisions: await rows(
        `SELECT id, instrument_id, kind, status, version, name, photo_id, updated_at
           FROM instrument_revisions ORDER BY id`,
      ),
      hazards: await rows(
        'SELECT revision_id, hazard_type, note FROM revision_hazards ORDER BY revision_id, hazard_type',
      ),
      ppe: await rows(
        `SELECT revision_id, equipment_item, note FROM revision_protective_equipment
          ORDER BY revision_id, equipment_item`,
      ),
      photos: await rows('SELECT id, owner_id FROM photos ORDER BY id'),
    };
  }

  /** How many rows of each kind still belong to instrument `instrumentId`. */
  async function leftOf(instrumentId: string, photoIds: string[]) {
    const count = async (sql: string, params: unknown[]) =>
      Number(((await dataSource.query(sql, params)) as Array<{ n: string }>)[0]!.n);
    return {
      instruments: await count('SELECT count(*) AS n FROM instruments WHERE id = $1', [
        instrumentId,
      ]),
      revisions: await count(
        'SELECT count(*) AS n FROM instrument_revisions WHERE instrument_id = $1',
        [instrumentId],
      ),
      childRows: await count(
        `SELECT (SELECT count(*) FROM revision_hazards h
                   WHERE NOT EXISTS (SELECT 1 FROM instrument_revisions r WHERE r.id = h.revision_id))
              + (SELECT count(*) FROM revision_protective_equipment p
                   WHERE NOT EXISTS (SELECT 1 FROM instrument_revisions r WHERE r.id = p.revision_id))
              AS n`,
        [],
      ),
      photos: await count('SELECT count(*) AS n FROM photos WHERE id = ANY($1::uuid[])', [
        photoIds,
      ]),
    };
  }

  function expectError(response: request.Response, status: number, code: string): ErrorResponse {
    expect(response.status).toBe(status);
    const body = ErrorResponse.parse(response.body);
    expect(body.code).toBe(code);
    return body;
  }

  function expectNotFound(response: request.Response): void {
    expectError(response, 404, 'NOT_FOUND');
  }

  async function mineIds(user: SignedIn): Promise<string[]> {
    const response = await http().get('/api/submissions/mine').set('Cookie', user.cookie);
    expect(response.status).toBe(200);
    return MySubmissions.parse(response.body).submissions.map((item) => item.id);
  }

  async function queueIds(): Promise<string[]> {
    const response = await as(http().get('/api/admin/review-queue'), admin.cookie);
    expect(response.status).toBe(200);
    return ReviewQueue.parse(response.body).items.map((item) => item.id);
  }

  describe('the delete', () => {
    it('S05.3 AC3 answers 200 DeletedInstrument with the slug and the live version’s name', async () => {
      const { update } = await pageWithHistory();

      const response = await remove();

      expect(response.status).toBe(200);
      expect(DeletedInstrument.parse(response.body)).toEqual({
        slug: 'rotary-evaporator',
        name: NEW_NAME,
      });
      expect(Object.keys(response.body as object).sort()).toEqual(['name', 'slug']);
      expect(update.content.name).toBe('Rotary evaporator');
    });

    it('S05.3 AC3 leaves no instrument, revision of any status, child row or photo of the page', async () => {
      const { older, update } = await pageWithHistory();
      expect((await reject(update.id, 'Add the vacuum step.')).status).toBe(200);
      const photoIds = [page.photoId, older.content.photoId, update.content.photoId];
      const statuses = (await stored()).revisions.map((row) => row.status).sort();
      expect(statuses).toEqual(['APPROVED', 'APPROVED', 'REJECTED']);

      expect((await remove()).status).toBe(200);

      expect(await leftOf(page.instrumentId, photoIds)).toEqual({
        instruments: 0,
        revisions: 0,
        childRows: 0,
        photos: 0,
      });
      const after = await stored();
      expect(after.instruments).toEqual([]);
      expect(after.revisions).toEqual([]);
      expect(after.hazards).toEqual([]);
      expect(after.ppe).toEqual([]);
    });

    it('S05.3 AC3 deletes a pending update with its rows and photo too', async () => {
      const update = await suggest();

      expect((await remove()).status).toBe(200);

      expect(await leftOf(page.instrumentId, [page.photoId, update.content.photoId])).toEqual({
        instruments: 0,
        revisions: 0,
        childRows: 0,
        photos: 0,
      });
    });

    it('S05.3 AC3 keeps another instrument’s page, its rows and a photo it also shows', async () => {
      const otherPage = await submitNew(author, {
        name: 'Fume hood',
        photoId: page.photoId,
      });
      const unrelated = await submitNew(other, { name: 'Centrifuge' });
      const unattachedPhoto = await insertPhoto(app, author.id);
      const before = await stored();
      const keptRevisions = before.revisions.filter(
        (row) => row.instrument_id !== page.instrumentId,
      );

      expect((await remove()).status).toBe(200);

      const after = await stored();
      expect(after.revisions).toEqual(keptRevisions);
      expect(after.instruments.map((row) => row.id)).toHaveLength(2);
      expect(after.hazards.map((row) => row.revision_id)).toEqual(
        before.hazards
          .filter((row) => keptRevisions.some((kept) => kept.id === row.revision_id))
          .map((row) => row.revision_id),
      );
      expect(after.photos).toEqual(before.photos);
      expect(after.photos.map((row) => row.id)).toEqual(
        expect.arrayContaining([page.photoId, unrelated.content.photoId, unattachedPhoto]),
      );
      expect(otherPage.content.photoId).toBe(page.photoId);
      expect((await preview(otherPage.id)).status).toBe(200);
    });
  });

  describe('after the delete', () => {
    it('S05.3 AC4 answers 404 for the page, the API and all three photos to anyone', async () => {
      const { older, update } = await pageWithHistory();
      const photoIds = [page.photoId, older.content.photoId, update.content.photoId];
      expect((await remove()).status).toBe(200);

      for (const cookie of [undefined, other.cookie, author.cookie, admin.cookie]) {
        expectNotFound(await publicPage(page.slug, cookie));
        for (const id of photoIds) {
          expectNotFound(await photo(id, cookie));
        }
      }
    });

    it('S05.3 AC4 removes the update from the queue and its author’s list; GET /submissions/:id 404', async () => {
      const update = await suggest();
      expect(await queueIds()).toEqual([update.id]);

      expect((await remove()).status).toBe(200);

      expect(await queueIds()).toEqual([]);
      expect(await mineIds(author)).toEqual([]);
      expectNotFound(await read(update.id, author.cookie));
      expectNotFound(await read(update.id, admin.cookie));
      expectNotFound(await read(page.revisionId, author.cookie));
    });

    it('S05.3 AC5 refuses preview, approve and reject of the update with 404 and publishes nothing', async () => {
      const update = await suggest();
      const opened = ReviewSubmission.parse((await preview(update.id)).body);
      expect((await remove()).status).toBe(200);

      expectNotFound(await preview(update.id));
      expectNotFound(await approve(update.id, opened.version));
      expectNotFound(await reject(update.id, 'Too late.'));
      expectNotFound(await publicPage());
      expect((await stored()).instruments).toEqual([]);
    });

    it('S05.3 AC5 refuses the author’s change and resubmission of the update with 404', async () => {
      const update = await suggest();
      expect((await reject(update.id, 'Add the vacuum step.')).status).toBe(200);
      const photoId = await insertPhoto(app, author.id);
      expect((await remove()).status).toBe(200);

      expectNotFound(
        await save(update.id, author.cookie, {
          ...validPage({ photoId, labRoomId }),
          safeOperation: 'Resubmitted text.',
        }),
      );
      const after = await stored();
      expect(after.revisions).toEqual([]);
      expect(after.instruments).toEqual([]);
    });

    it('S05.3 AC5 refuses a later update suggestion with 404', async () => {
      expect((await remove()).status).toBe(200);
      const photoId = await insertPhoto(app, author.id);

      expectNotFound(
        await http()
          .post(`/api/instruments/${page.slug}/updates`)
          .set('Cookie', author.cookie)
          .send(validPage({ photoId, labRoomId })),
      );
    });

    it('S05.3 AC5 a delete and an approval of its update at the same moment end in an allowed outcome', async () => {
      for (let round = 0; round < 5; round += 1) {
        if (round > 0) {
          page = await publishPage(app, author, admin.cookie);
        }
        const update = await suggest();

        const [deleted, approved] = await Promise.all([
          remove(page.slug, admin.cookie),
          approve(update.id, 1, secondAdmin.cookie),
        ]);

        expect(deleted.status).toBe(200);
        expect([200, 404]).toContain(approved.status);
        if (approved.status === 404) {
          expectNotFound(approved);
        }
        expect(DeletedInstrument.parse(deleted.body).slug).toBe(page.slug);
        expectNotFound(await publicPage(page.slug));
        const left = await stored();
        expect(left.instruments).toEqual([]);
        expect(left.revisions).toEqual([]);
      }
    });

    it('S05.3 AC5 a delete and a suggestion at the same moment leave nothing behind', async () => {
      const photoId = await insertPhoto(app, author.id);

      const [deleted, suggested] = await Promise.all([
        remove(),
        http()
          .post(`/api/instruments/${page.slug}/updates`)
          .set('Cookie', author.cookie)
          .send(validPage({ photoId, labRoomId })),
      ]);

      expect(deleted.status).toBe(200);
      expect([201, 404]).toContain(suggested.status);
      const left = await stored();
      expect(left.instruments).toEqual([]);
      expect(left.revisions).toEqual([]);
    });

    it('S05.3 AC8 gives a new page with the same name the freed address and only its own content', async () => {
      const update = await suggest();
      expect((await remove()).status).toBe(200);

      const fresh = await submitNew(other, { safeOperation: 'Only the new page’s text.' });
      const decision = await approve(fresh.id, 1);

      expect(decision.status).toBe(200);
      const published = PublishedSafetyPage.parse((await publicPage('rotary-evaporator')).body);
      expect(published.slug).toBe('rotary-evaporator');
      expect(published.page.content.safeOperation).toBe('Only the new page’s text.');
      expect(published.page.content.photoId).toBe(fresh.content.photoId);
      expect((await photo(fresh.content.photoId)).status).toBe(200);
      expectNotFound(await photo(page.photoId));
      expectNotFound(await photo(update.content.photoId));
    });
  });

  describe('refusals', () => {
    it('S05.3 AC6 refuses anonymous with 401 and deletes nothing', async () => {
      const before = await stored();

      const anonymous = await http()
        .delete(`/api/admin/instruments/${page.slug}`)
        .set('Content-Type', 'application/json');

      expectError(anonymous, 401, 'UNAUTHENTICATED');
      expect(await stored()).toEqual(before);
    });

    it('S05.3 AC6 refuses pending, rejected, contributor and the page’s contributor author with 403', async () => {
      const before = await stored();

      for (const user of [pending, rejected, other, author]) {
        expectError(await remove(page.slug, user.cookie), 403, 'FORBIDDEN');
      }
      expect(await stored()).toEqual(before);
      expect((await publicPage()).status).toBe(200);
    });

    it('S05.3 AC6 answers 404 for an unknown slug and a pending or rejected new page', async () => {
      const pendingNew = await submitNew(other, { name: 'Centrifuge' });
      const rejectedNew = await submitNew(other, { name: 'Fume hood' });
      expect((await reject(rejectedNew.id, 'Add the sash height.')).status).toBe(200);
      const before = await stored();

      expectNotFound(await remove('no-such-page'));
      expectNotFound(await remove('centrifuge'));
      expectNotFound(await remove('fume-hood'));
      expect(await stored()).toEqual(before);
      expect((await preview(pendingNew.id)).status).toBe(200);
    });

    it('S05.3 AC6 answers 404 to a second delete of the same page', async () => {
      expect((await remove()).status).toBe(200);

      expectNotFound(await remove());
    });

    it('S05.3 AC6 of two admins deleting at the same moment, one gets 200 and the other 404', async () => {
      await suggest();

      const responses = await Promise.all([
        remove(page.slug, admin.cookie),
        remove(page.slug, secondAdmin.cookie),
      ]);

      expect(responses.map((response) => response.status).sort()).toEqual([200, 404]);
      expect((await stored()).instruments).toEqual([]);
    });

    it('S05.3 AC6 refuses a slug over 200 characters with 400', async () => {
      const before = await stored();

      expectError(await remove('a'.repeat(201)), 400, 'VALIDATION_FAILED');
      expect(await stored()).toEqual(before);
    });

    it('S05.3 AC6 refuses a foreign Origin with 403 before any change', async () => {
      const before = await stored();

      const response = await remove().set('Origin', 'https://evil.example');

      expectError(response, 403, 'FORBIDDEN');
      expect(await stored()).toEqual(before);
    });
  });
});
