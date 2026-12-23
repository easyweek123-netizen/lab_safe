import { ErrorResponse, InstrumentSearchResults, type LabRoom } from '@labsafe/shared';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createSignedInUser } from './auth-helpers';
import { createTestApp, resetTables } from './helpers';
import { firstLabRoomId, insertPhoto, publishPage, validPage } from './page-helpers';

type SignedIn = { id: string; cookie: string };

describe('GET /api/instruments: search by name (S06.1)', () => {
  let app: INestApplication;
  let author: SignedIn;
  let admin: SignedIn;
  let labRoom: LabRoom;

  beforeAll(async () => {
    app = await createTestApp({ COOKIE_SECURE: 'false' });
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
    admin = await createSignedInUser(app, {
      name: 'Anna Admin',
      email: 'admin@lab.test',
      role: 'ADMIN',
      status: 'APPROVED',
    });
    const labRoomId = await firstLabRoomId(app);
    const rows: LabRoom[] = await app
      .get(DataSource)
      .query('SELECT id, code, name FROM lab_rooms WHERE id = $1', [labRoomId]);
    labRoom = rows[0]!;
  });

  const http = () => request(app.getHttpServer());

  /** Publishes a page named `name` with no manufacturer or model unless `overrides` give them. */
  function publish(name: string, overrides: Record<string, unknown> = {}) {
    return publishPage(app, author, admin.cookie, {
      name,
      manufacturer: null,
      model: null,
      ...overrides,
    });
  }

  /** Submits a new page named `name` and leaves it pending; returns the revision id. */
  async function submitNew(name: string): Promise<string> {
    const photoId = await insertPhoto(app, author.id);
    const response = await http()
      .post('/api/submissions')
      .set('Cookie', author.cookie)
      .send({ ...validPage({ photoId, labRoomId: labRoom.id }), name });
    expect(response.status).toBe(201);
    return (response.body as { id: string }).id;
  }

  async function rejectNew(name: string): Promise<void> {
    const id = await submitNew(name);
    const response = await http()
      .post(`/api/admin/submissions/${id}/reject`)
      .set('Cookie', admin.cookie)
      .send({ note: 'Please add the model.' });
    expect(response.status).toBe(200);
  }

  /** `GET /api/instruments` with the raw query string `query`; expects 200 and the contract. */
  async function search(query = ''): Promise<InstrumentSearchResults> {
    const response = await http().get(`/api/instruments${query}`);
    expect(response.status).toBe(200);
    return InstrumentSearchResults.parse(response.body);
  }

  async function namesFor(query: string): Promise<string[]> {
    return (await search(query)).items.map((item) => item.name);
  }

  function expectValidationFailedOnQ(response: request.Response): void {
    expect(response.status).toBe(400);
    const body = ErrorResponse.parse(response.body);
    expect(body.code).toBe('VALIDATION_FAILED');
    expect(body.fields?.map((field) => field.path)).toEqual(['q']);
    expect(response.body).not.toHaveProperty('items');
  }

  describe('the list of all published pages', () => {
    it('S06.1 AC1 lists only the three published pages, alphabetically ignoring case, with exactly the five fields', async () => {
      const balance = await publish('Balance', {
        hazardLevel: 'LOW',
        trainingRequired: false,
        trainingGivenBy: null,
      });
      const autoclave = await publish('autoclave', { hazardLevel: 'HIGH' });
      const centrifuge = await publish('Centrifuge');
      await submitNew('Freeze dryer');
      await rejectNew('Glove box');

      const response = await http().get('/api/instruments');

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        items: [
          {
            slug: autoclave.slug,
            name: 'autoclave',
            photoId: autoclave.photoId,
            labRoom,
            hazardLevel: 'HIGH',
          },
          {
            slug: balance.slug,
            name: 'Balance',
            photoId: balance.photoId,
            labRoom,
            hazardLevel: 'LOW',
          },
          {
            slug: centrifuge.slug,
            name: 'Centrifuge',
            photoId: centrifuge.photoId,
            labRoom,
            hazardLevel: 'MEDIUM',
          },
        ],
      });
      const raw = JSON.stringify(response.body);
      expect(raw).not.toContain('Freeze dryer');
      expect(raw).not.toContain('Glove box');
      expect(raw).not.toContain('Ada Author');
      expect(raw).not.toContain(author.id);
    });

    it('S06.1 AC1 orders pages with the same name by slug', async () => {
      await publish('Balance');
      await publish('balance');
      await publish('Autoclave');

      const items = (await search()).items;

      expect(items.map((item) => item.slug)).toEqual(['autoclave', 'balance', 'balance-2']);
    });

    it('S06.1 AC1 gives every caller the same answer', async () => {
      await publish('Balance');
      await submitNew('Freeze dryer');

      const anonymous = await http().get('/api/instruments');
      const forAuthor = await http().get('/api/instruments').set('Cookie', author.cookie);
      const forAdmin = await http().get('/api/instruments').set('Cookie', admin.cookie);

      expect(forAuthor.status).toBe(200);
      expect(forAdmin.status).toBe(200);
      expect(forAuthor.body).toEqual(anonymous.body);
      expect(forAdmin.body).toEqual(anonymous.body);
      expect((anonymous.body as InstrumentSearchResults).items).toHaveLength(1);
    });
  });

  describe('matching the text', () => {
    beforeEach(async () => {
      await publish('Rotary evaporator', { manufacturer: 'Büchi', model: 'R-300' });
      await publish('Fume hood', { manufacturer: 'Köttermann' });
      await publish('Analytical balance', { model: 'XS205' });
    });

    it.each([
      'rotary',
      'ROTARY',
      'evaporator',
      'Evaporator',
      'büchi',
      'r-300',
      'R-300',
      'tary eva',
    ])('S06.1 AC2 finds "Rotary evaporator" by %j', async (q) => {
      expect(await namesFor(`?q=${encodeURIComponent(q)}`)).toEqual(['Rotary evaporator']);
    });

    it('S06.1 AC2 matches the manufacturer and the model of the other pages too', async () => {
      expect(await namesFor('?q=k%C3%B6tter')).toEqual(['Fume hood']);
      expect(await namesFor('?q=xs205')).toEqual(['Analytical balance']);
    });

    it('S06.1 AC2 drops leading and trailing spaces', async () => {
      expect(await namesFor('?q=%20%20rotary%20')).toEqual(['Rotary evaporator']);
    });

    it('S06.1 AC2 lists every published page for only spaces, the same as no text or an empty q', async () => {
      const all = ['Analytical balance', 'Fume hood', 'Rotary evaporator'];

      expect(await namesFor('')).toEqual(all);
      expect(await namesFor('?q=%20%20%20')).toEqual(all);
      expect(await namesFor('?q=')).toEqual(all);
    });

    it('S06.1 AC2 matches a word of several pages and lists them alphabetically', async () => {
      expect(await namesFor('?q=a')).toEqual([
        'Analytical balance',
        'Fume hood',
        'Rotary evaporator',
      ]);
      expect(await namesFor('?q=bal')).toEqual(['Analytical balance']);
    });
  });

  describe('wildcard characters match only themselves', () => {
    beforeEach(async () => {
      await publish('Oven 100%');
      await publish('Heat_block');
      await publish('Hot plate');
    });

    it('S06.1 AC3 finds only "Oven 100%" for %', async () => {
      expect(await namesFor('?q=%25')).toEqual(['Oven 100%']);
    });

    it('S06.1 AC3 finds only "Heat_block" for _', async () => {
      expect(await namesFor('?q=_')).toEqual(['Heat_block']);
    });

    it('S06.1 AC3 matches % and _ in the manufacturer and model too', async () => {
      await publish('Stirrer', { manufacturer: 'IKA_Werke', model: '50%' });

      expect(await namesFor('?q=_')).toEqual(['Heat_block', 'Stirrer']);
      expect(await namesFor('?q=%25')).toEqual(['Oven 100%', 'Stirrer']);
    });

    it('S06.1 AC3 matches a backslash only literally', async () => {
      expect(await namesFor('?q=%5C')).toEqual([]);

      await publish('Shaker', { model: 'KS\\4000' });

      expect(await namesFor('?q=%5C')).toEqual(['Shaker']);
      expect(await namesFor('?q=s%5C4')).toEqual(['Shaker']);
    });
  });

  describe('nothing found', () => {
    it('S06.1 AC4 answers an empty list when nothing matches', async () => {
      await publish('Rotary evaporator');

      expect(await search('?q=zzz')).toEqual({ items: [] });
    });

    it('S06.1 AC4 answers an empty list when no page is published', async () => {
      await submitNew('Freeze dryer');

      expect(await search()).toEqual({ items: [] });
    });
  });

  describe('invalid text', () => {
    it('S06.1 AC11 refuses a text over 200 characters with 400 VALIDATION_FAILED on q', async () => {
      await publish('Rotary evaporator');

      expectValidationFailedOnQ(await http().get(`/api/instruments?q=${'a'.repeat(201)}`));
      expect(await namesFor(`?q=${'a'.repeat(200)}`)).toEqual([]);
    });

    it('S06.1 AC11 refuses q given twice with 400 VALIDATION_FAILED on q', async () => {
      await publish('Oven');
      await publish('Balance');

      expectValidationFailedOnQ(await http().get('/api/instruments?q=oven&q=balance'));
      expectValidationFailedOnQ(await http().get('/api/instruments?q=oven&q=oven'));
    });
  });
});
