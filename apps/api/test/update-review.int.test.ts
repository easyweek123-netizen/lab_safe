import {
  ErrorResponse,
  MySubmissions,
  PublishedSafetyPage,
  ReviewDecision,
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

const UNKNOWN_ID = '5c1f3d2e-8b7a-4c6d-9e0f-1a2b3c4d5e6f';
const NEW_SAFE_OPERATION = 'Lower the flask only after the rotation has started.';
const FIXED_SAFE_OPERATION = 'Lower the flask slowly, only after the rotation has started.';
const HIJACKED = 'Hijacked safe operation text.';
const NOTE = 'The vacuum step is missing.\nAdd it before the rotation.';
const NEW_NAME = 'Rotary evaporator R-300';

/** Every row a decision or a refused call could touch, in a fixed order, to prove nothing changed. */
interface Stored {
  instruments: Array<Record<string, unknown>>;
  revisions: Array<Record<string, unknown>>;
  hazards: Array<Record<string, unknown>>;
  ppe: Array<Record<string, unknown>>;
}

describe('reviewing an update (S05.2)', () => {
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

  const publicPage = (slug = page.slug, cookie?: string) =>
    as(http().get(`/api/instruments/${slug}`), cookie);
  const photo = (id: string, cookie?: string) => as(http().get(`/api/photos/${id}`), cookie);
  const read = (id: string, cookie?: string) => as(http().get(`/api/submissions/${id}`), cookie);
  const queue = (cookie: string | undefined = admin.cookie) =>
    as(http().get('/api/admin/review-queue'), cookie);
  const preview = (id: string, cookie: string | undefined = admin.cookie) =>
    as(http().get(`/api/admin/submissions/${id}`), cookie);

  function save(id: string, cookie: string | undefined, body: unknown): request.Test {
    return as(http().put(`/api/submissions/${id}`), cookie).send(body as object);
  }

  function approve(id: string, version: number, cookie: string | undefined = admin.cookie) {
    return as(http().post(`/api/admin/submissions/${id}/approve`), cookie).send({ version });
  }

  function reject(id: string, note: unknown, cookie: string | undefined = admin.cookie) {
    return as(http().post(`/api/admin/submissions/${id}/reject`), cookie).send({ note });
  }

  /** The author's pending update: a new Safe operation text and a new photo of their own. */
  async function suggestPending(overrides: Record<string, unknown> = {}): Promise<Submission> {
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

  /** A pending new page named `name` by `user`, with a photo of their own. */
  async function submitNew(user: SignedIn, name: string): Promise<Submission> {
    const photoId = await insertPhoto(app, user.id);
    const response = await http()
      .post('/api/submissions')
      .set('Cookie', user.cookie)
      .send({ ...validPage({ photoId, labRoomId }), name });
    expect(response.status).toBe(201);
    return Submission.parse(response.body);
  }

  /** The author's update, rejected by the admin with `NOTE`. */
  async function rejectedUpdate(): Promise<Submission> {
    const update = await suggestPending();
    const response = await reject(update.id, NOTE);
    expect(response.status).toBe(200);
    return update;
  }

  async function stored(): Promise<Stored> {
    const rows = async (sql: string) => (await dataSource.query(sql)) as Stored['revisions'];
    return {
      instruments: await rows(
        'SELECT id, slug, published_revision_id, created_by, updated_at FROM instruments ORDER BY id',
      ),
      revisions: await rows(
        `SELECT id, instrument_id, kind, status, version, name, safe_operation, photo_id,
                submitted_at, reviewed_by, reviewed_at, review_note, updated_at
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

  function expectNotFound(response: request.Response): void {
    expectError(response, 404, 'NOT_FOUND');
  }

  async function mine(): Promise<MySubmissions['submissions']> {
    const response = await http().get('/api/submissions/mine').set('Cookie', author.cookie);
    expect(response.status).toBe(200);
    return MySubmissions.parse(response.body).submissions;
  }

  async function row(id: string): Promise<MySubmissions['submissions'][number]> {
    const found = (await mine()).find((item) => item.id === id);
    expect(found).toBeDefined();
    return found!;
  }

  async function queueIds(): Promise<string[]> {
    const response = await queue();
    expect(response.status).toBe(200);
    return ReviewQueue.parse(response.body).items.map((item) => item.id);
  }

  /** Sets the stored `submitted_at` of revision `id`, to make ties and a fixed order. */
  async function setSubmittedAt(id: string, at: string): Promise<void> {
    await dataSource.query('UPDATE instrument_revisions SET submitted_at = $2 WHERE id = $1', [
      id,
      at,
    ]);
  }

  describe('the queue', () => {
    it('S05.2 AC1 lists a pending update marked UPDATE with its author and date between new pages, oldest submission first', async () => {
      const first = await submitNew(other, 'Centrifuge');
      const update = await suggestPending();
      const last = await submitNew(other, 'Fume hood');
      await setSubmittedAt(first.id, '2026-11-20T08:00:00.000Z');
      await setSubmittedAt(update.id, '2026-11-21T08:00:00.000Z');
      await setSubmittedAt(last.id, '2026-11-22T08:00:00.000Z');

      const response = await queue();

      expect(response.status).toBe(200);
      expect(ReviewQueue.parse(response.body).items).toEqual([
        {
          id: first.id,
          name: 'Centrifuge',
          kind: 'NEW',
          submittedBy: { id: other.id, name: 'Otto Other' },
          submittedAt: '2026-11-20T08:00:00.000Z',
        },
        {
          id: update.id,
          name: 'Rotary evaporator',
          kind: 'UPDATE',
          submittedBy: { id: author.id, name: 'Ada Author' },
          submittedAt: '2026-11-21T08:00:00.000Z',
        },
        {
          id: last.id,
          name: 'Fume hood',
          kind: 'NEW',
          submittedBy: { id: other.id, name: 'Otto Other' },
          submittedAt: '2026-11-22T08:00:00.000Z',
        },
      ]);
    });

    it('S05.2 AC1 orders an update and a new page with the same date by id', async () => {
      const fresh = await submitNew(other, 'Centrifuge');
      const update = await suggestPending();
      const at = '2026-11-20T08:00:00.000Z';
      await setSubmittedAt(fresh.id, at);
      await setSubmittedAt(update.id, at);

      expect(await queueIds()).toEqual([fresh.id, update.id].sort());
    });

    it('S05.2 AC1 a resubmitted update moves to its resubmission date, after the pages submitted before it', async () => {
      const update = await rejectedUpdate();
      await setSubmittedAt(update.id, '2026-11-20T08:00:00.000Z');
      const fresh = await submitNew(other, 'Centrifuge');
      await setSubmittedAt(fresh.id, '2026-11-21T08:00:00.000Z');
      expect(await queueIds()).toEqual([fresh.id]);

      const resubmitted = await save(update.id, author.cookie, {
        ...update.content,
        safeOperation: FIXED_SAFE_OPERATION,
      });

      expect(resubmitted.status).toBe(200);
      expect(await queueIds()).toEqual([fresh.id, update.id]);
      const item = ReviewQueue.parse((await queue()).body).items[1]!;
      expect(item.kind).toBe('UPDATE');
      expect(item.submittedAt).toBe(Submission.parse(resubmitted.body).submittedAt);
      expect(Date.parse(item.submittedAt)).toBeGreaterThan(Date.parse(fresh.submittedAt));
    });
  });

  describe('rejecting an update', () => {
    it('S05.2 AC3 refuses an empty note with 400 VALIDATION_FAILED on note; nothing changes', async () => {
      const update = await suggestPending();
      const before = await stored();

      for (const note of ['', '   \n ']) {
        const body = expectError(await reject(update.id, note), 400, 'VALIDATION_FAILED');
        expect(body.fields?.map((field) => field.path)).toEqual(['note']);
      }
      expect(await stored()).toEqual(before);
      expect(await queueIds()).toEqual([update.id]);
    });

    it('S05.2 AC3 rejects with a note: 200 REJECTED, out of the queue, the public body byte for byte unchanged', async () => {
      const publicBefore = await publicPage();
      expect(publicBefore.status).toBe(200);
      const update = await suggestPending();

      const response = await reject(update.id, NOTE);

      expect(response.status).toBe(200);
      expect(ReviewDecision.parse(response.body)).toEqual({
        id: update.id,
        status: 'REJECTED',
        slug: null,
      });
      expect(await queueIds()).toEqual([]);
      const publicAfter = await publicPage();
      expect(publicAfter.status).toBe(200);
      expect(publicAfter.text).toBe(publicBefore.text);
      const instruments = (await dataSource.query(
        'SELECT slug, published_revision_id FROM instruments',
      )) as Array<Record<string, unknown>>;
      expect(instruments).toEqual([{ slug: page.slug, published_revision_id: page.revisionId }]);
    });

    it("S05.2 AC3 the author's My submissions shows the update as UPDATE, REJECTED, with the note word for word", async () => {
      const update = await rejectedUpdate();

      expect(await row(update.id)).toMatchObject({
        kind: 'UPDATE',
        status: 'REJECTED',
        reviewNote: NOTE,
        slug: null,
        livePage: null,
      });
    });
  });

  describe('resubmitting a rejected update', () => {
    it('S05.2 AC4 the live row names the rejected update as its open update, and no second update can start', async () => {
      const update = await rejectedUpdate();

      expect((await row(page.revisionId)).livePage).toEqual({
        openUpdate: { id: update.id, status: 'REJECTED' },
        deletionRequest: null,
      });
      const second = await http()
        .post(`/api/instruments/${page.slug}/updates`)
        .set('Cookie', author.cookie)
        .send({ ...update.content, safeOperation: FIXED_SAFE_OPERATION });
      expectError(second, 409, 'UPDATE_IN_PROGRESS');
    });

    it('S05.2 AC4 the author reads the rejected update with its note for the fix form', async () => {
      const update = await rejectedUpdate();

      const response = await read(update.id, author.cookie);

      expect(response.status).toBe(200);
      expect(Submission.parse(response.body)).toMatchObject({
        id: update.id,
        kind: 'UPDATE',
        status: 'REJECTED',
        reviewNote: NOTE,
        content: update.content,
      });
    });

    it('S05.2 AC4 resubmitting makes it PENDING with a new date and no note, back in the queue; the public body unchanged throughout', async () => {
      const publicBefore = (await publicPage()).text;
      const update = await rejectedUpdate();
      expect((await publicPage()).text).toBe(publicBefore);

      const response = await save(update.id, author.cookie, {
        ...update.content,
        safeOperation: FIXED_SAFE_OPERATION,
      });

      expect(response.status).toBe(200);
      const saved = Submission.parse(response.body);
      expect(saved).toMatchObject({
        id: update.id,
        kind: 'UPDATE',
        status: 'PENDING',
        reviewNote: null,
      });
      expect(Date.parse(saved.submittedAt)).toBeGreaterThan(Date.parse(update.submittedAt));
      expect(await queueIds()).toEqual([update.id]);
      expect((await row(page.revisionId)).livePage).toEqual({
        openUpdate: { id: update.id, status: 'PENDING' },
        deletionRequest: null,
      });
      expect((await publicPage()).text).toBe(publicBefore);
    });
  });

  describe('a save after a rejection', () => {
    for (const kind of ['UPDATE', 'NEW'] as const) {
      it(`S05.2 AC5 a PUT from the edit form opened while pending resubmits a rejected ${kind}: PENDING, no note, new date, in the queue, the preview shows the saved text`, async () => {
        const opened =
          kind === 'UPDATE' ? await suggestPending() : await submitNew(other, 'Fume hood');
        const owner = kind === 'UPDATE' ? author : other;
        expect(opened.status).toBe('PENDING');
        const rejection = await reject(opened.id, NOTE);
        expect(rejection.status).toBe(200);

        // The form still holds the content loaded while the page was pending.
        const response = await save(opened.id, owner.cookie, {
          ...opened.content,
          safeOperation: FIXED_SAFE_OPERATION,
        });

        expect(response.status).toBe(200);
        const saved = Submission.parse(response.body);
        expect(saved).toMatchObject({ id: opened.id, kind, status: 'PENDING', reviewNote: null });
        expect(saved.content.safeOperation).toBe(FIXED_SAFE_OPERATION);
        expect(Date.parse(saved.submittedAt)).toBeGreaterThan(Date.parse(opened.submittedAt));
        const [stored] = (await dataSource.query(
          'SELECT status, review_note, reviewed_by, reviewed_at FROM instrument_revisions WHERE id = $1',
          [opened.id],
        )) as Array<Record<string, unknown>>;
        expect(stored).toEqual({
          status: 'PENDING',
          review_note: null,
          reviewed_by: null,
          reviewed_at: null,
        });
        expect(await queueIds()).toEqual([opened.id]);

        const shown = await preview(opened.id);
        expect(shown.status).toBe(200);
        const body = ReviewSubmission.parse(shown.body);
        expect(body).toMatchObject({ id: opened.id, kind, status: 'PENDING' });
        expect(body.page.content.safeOperation).toBe(FIXED_SAFE_OPERATION);
        expect(body.liveSlug).toBe(kind === 'UPDATE' ? page.slug : null);

        const listed = await http().get('/api/submissions/mine').set('Cookie', owner.cookie);
        const item = MySubmissions.parse(listed.body).submissions.find((s) => s.id === opened.id);
        expect(item).toMatchObject({ status: 'PENDING', reviewNote: null });
      });
    }
  });

  describe('while rejected', () => {
    it('S05.2 AC6 the public page is the old version, without the new text or photo, and the new photo is 404 to an anonymous visitor', async () => {
      const publicBefore = await publicPage();
      const update = await rejectedUpdate();

      const after = await publicPage();
      expect(after.status).toBe(200);
      expect(after.text).toBe(publicBefore.text);
      expect(after.text).not.toContain(NEW_SAFE_OPERATION);
      expect(after.text).not.toContain(update.content.photoId);
      expect(after.text).not.toContain(NOTE);
      expectNotFound(await photo(update.content.photoId));
      expect((await photo(page.photoId)).status).toBe(200);
    });

    it('S05.2 AC6 the new photo answers a pending, a rejected and a second contributor 404 like an unknown id; its author and an admin 200', async () => {
      const update = await rejectedUpdate();
      const unknown = await photo(UNKNOWN_ID, admin.cookie);
      expectNotFound(unknown);

      for (const account of [pending, rejected, other]) {
        const response = await photo(update.content.photoId, account.cookie);
        expectNotFound(response);
        expect(response.body).toEqual(unknown.body);
        expect((await publicPage(page.slug, account.cookie)).text).not.toContain(
          NEW_SAFE_OPERATION,
        );
      }
      for (const account of [author, admin]) {
        const response = await photo(update.content.photoId, account.cookie);
        expect(response.status).toBe(200);
        expect(response.headers['content-type']).toMatch(/^image\/jpeg/);
      }
    });

    it('S05.2 AC6 GET /api/submissions/:id: its author and an admin 200; anonymous, pending, rejected and a second contributor 404 like an unknown id', async () => {
      const update = await rejectedUpdate();
      const unknown = await read(UNKNOWN_ID, author.cookie);
      expectNotFound(unknown);

      for (const cookie of [undefined, pending.cookie, rejected.cookie, other.cookie]) {
        const response = await read(update.id, cookie);
        expectNotFound(response);
        expect(response.body).toEqual(unknown.body);
      }
      for (const account of [author, admin]) {
        const response = await read(update.id, account.cookie);
        expect(response.status).toBe(200);
        expect(Submission.parse(response.body)).toMatchObject({
          id: update.id,
          status: 'REJECTED',
          reviewNote: NOTE,
        });
      }
    });

    it('S05.2 AC6 PUT /api/submissions/:id: everyone else, an admin included, 404 like an unknown id and nothing changes; the author resubmits', async () => {
      const update = await rejectedUpdate();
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

      const own = await save(update.id, author.cookie, {
        ...update.content,
        safeOperation: FIXED_SAFE_OPERATION,
      });
      expect(own.status).toBe(200);
      expect(Submission.parse(own.body).status).toBe('PENDING');
    });
  });

  describe('approving an update', () => {
    it("S05.2 AC7 publishes the new text and photo at the same address with today's approval by the admin", async () => {
      const update = await suggestPending();
      const before = Date.now();

      const response = await approve(update.id, 1);

      expect(response.status).toBe(200);
      expect(ReviewDecision.parse(response.body)).toEqual({
        id: update.id,
        status: 'APPROVED',
        slug: page.slug,
      });
      const published = await publicPage();
      expect(published.status).toBe(200);
      const body = PublishedSafetyPage.parse(published.body);
      expect(body.slug).toBe(page.slug);
      expect(body.page.content.safeOperation).toBe(NEW_SAFE_OPERATION);
      expect(body.page.content.photoId).toBe(update.content.photoId);
      expect(body.page.lastApproved.approverName).toBe('Anna Admin');
      const approvedAt = Date.parse(body.page.lastApproved.at);
      expect(approvedAt).toBeGreaterThanOrEqual(before - 1000);
      expect(approvedAt).toBeLessThanOrEqual(Date.now() + 1000);
      expect((await photo(update.content.photoId)).status).toBe(200);
      const instruments = (await dataSource.query(
        'SELECT id, slug, published_revision_id FROM instruments',
      )) as Array<Record<string, unknown>>;
      expect(instruments).toEqual([
        { id: page.instrumentId, slug: page.slug, published_revision_id: update.id },
      ]);
    });

    it('S05.2 AC7 the old photo answers 404 to an anonymous visitor and other accounts, 200 to its owner and an admin', async () => {
      const update = await suggestPending();
      expect((await approve(update.id, 1)).status).toBe(200);

      for (const cookie of [undefined, pending.cookie, rejected.cookie, other.cookie]) {
        expectNotFound(await photo(page.photoId, cookie));
      }
      for (const account of [author, admin]) {
        expect((await photo(page.photoId, account.cookie)).status).toBe(200);
      }
    });

    it("S05.2 AC7 the author's update is APPROVED with the public address and is the live row with no open update; its PUT is 409 ALREADY_REVIEWED", async () => {
      const update = await suggestPending();
      expect((await approve(update.id, 1)).status).toBe(200);

      expect(await row(update.id)).toMatchObject({
        kind: 'UPDATE',
        status: 'APPROVED',
        slug: page.slug,
        reviewNote: null,
        livePage: { openUpdate: null },
      });
      expect((await row(page.revisionId)).livePage).toBeNull();

      const before = await stored();
      const response = await save(update.id, author.cookie, {
        ...update.content,
        safeOperation: HIJACKED,
      });
      expectError(response, 409, 'ALREADY_REVIEWED');
      expect(await stored()).toEqual(before);
    });

    it('S05.2 AC7 after the approval a new update can be suggested: 201', async () => {
      const update = await suggestPending();
      expect((await approve(update.id, 1)).status).toBe(200);
      const photoId = await insertPhoto(app, author.id);

      const response = await http()
        .post(`/api/instruments/${page.slug}/updates`)
        .set('Cookie', author.cookie)
        .send({ ...validPage({ photoId, labRoomId }), safeOperation: FIXED_SAFE_OPERATION });

      expect(response.status).toBe(201);
      const next = Submission.parse(response.body);
      expect(next).toMatchObject({ kind: 'UPDATE', status: 'PENDING' });
      expect((await row(update.id)).livePage).toEqual({
        openUpdate: { id: next.id, status: 'PENDING' },
        deletionRequest: null,
      });
    });
  });

  describe('a rename', () => {
    it('S05.2 AC8 approving a renamed update keeps the address; the public name and the live row are new; the new name has no page', async () => {
      const update = await suggestPending({ name: NEW_NAME });

      const response = await approve(update.id, 1);

      expect(response.status).toBe(200);
      expect(ReviewDecision.parse(response.body).slug).toBe('rotary-evaporator');
      const published = await publicPage('rotary-evaporator');
      expect(published.status).toBe(200);
      expect(PublishedSafetyPage.parse(published.body).page.content.name).toBe(NEW_NAME);
      expect(await row(update.id)).toMatchObject({
        name: NEW_NAME,
        slug: 'rotary-evaporator',
        livePage: { openUpdate: null },
      });
      expectNotFound(await publicPage('rotary-evaporator-r-300'));
      const slugs = (await dataSource.query('SELECT slug FROM instruments')) as Array<{
        slug: string;
      }>;
      expect(slugs).toEqual([{ slug: 'rotary-evaporator' }]);
    });
  });

  describe('who may review an update', () => {
    const refused: Array<[string, number, string, () => string | undefined]> = [
      ['an anonymous visitor', 401, 'UNAUTHENTICATED', () => undefined],
      ['a pending account', 403, 'FORBIDDEN', () => pending.cookie],
      ['a rejected account', 403, 'FORBIDDEN', () => rejected.cookie],
      ['an approved contributor', 403, 'FORBIDDEN', () => other.cookie],
      ["the update's author", 403, 'FORBIDDEN', () => author.cookie],
    ];

    for (const [label, status, code, cookie] of refused) {
      it(`S05.2 AC9 answers ${label} ${status} on the queue, the preview, approve and reject; nothing changes and no content is returned`, async () => {
        const update = await suggestPending();
        const before = await stored();

        for (const response of [
          // Built here, not with the helpers: their default cookie is the admin's.
          await as(http().get('/api/admin/review-queue'), cookie()),
          await as(http().get(`/api/admin/submissions/${update.id}`), cookie()),
          await as(http().post(`/api/admin/submissions/${update.id}/approve`), cookie()).send({
            version: 1,
          }),
          await as(http().post(`/api/admin/submissions/${update.id}/reject`), cookie()).send({
            note: NOTE,
          }),
        ]) {
          expectError(response, status, code);
          expect(response.text).not.toContain(NEW_SAFE_OPERATION);
          expect(response.text).not.toContain('Rotary evaporator');
          expect(response.text).not.toContain(update.content.photoId);
        }
        expect(await stored()).toEqual(before);
      });
    }

    it('S05.2 AC9 deciding an approved update again is 409 ALREADY_REVIEWED; nothing changes', async () => {
      const update = await suggestPending();
      expect((await approve(update.id, 1)).status).toBe(200);
      const before = await stored();

      expectError(await approve(update.id, 1), 409, 'ALREADY_REVIEWED');
      expectError(await reject(update.id, NOTE), 409, 'ALREADY_REVIEWED');
      expect(await stored()).toEqual(before);
    });

    it('S05.2 AC9 deciding a rejected update again is 409 ALREADY_REVIEWED; nothing changes', async () => {
      const update = await rejectedUpdate();
      const before = await stored();

      expectError(await approve(update.id, 1), 409, 'ALREADY_REVIEWED');
      expectError(await reject(update.id, NOTE), 409, 'ALREADY_REVIEWED');
      expect(await stored()).toEqual(before);
    });

    it("S05.2 AC9 approving an update after the author's change is 409 SUBMISSION_CHANGED; nothing published; the new version approves", async () => {
      const update = await suggestPending();
      const seen = ReviewSubmission.parse((await preview(update.id)).body);
      const saved = await save(update.id, author.cookie, {
        ...update.content,
        safeOperation: FIXED_SAFE_OPERATION,
      });
      expect(saved.status).toBe(200);
      const publicBefore = (await publicPage()).text;
      const before = await stored();

      expectError(await approve(update.id, seen.version), 409, 'SUBMISSION_CHANGED');
      expect(await stored()).toEqual(before);
      expect((await publicPage()).text).toBe(publicBefore);

      const reloaded = ReviewSubmission.parse((await preview(update.id)).body);
      expect((await approve(update.id, reloaded.version)).status).toBe(200);
      expect(PublishedSafetyPage.parse((await publicPage()).body).page.content.safeOperation).toBe(
        FIXED_SAFE_OPERATION,
      );
    });
  });
});
