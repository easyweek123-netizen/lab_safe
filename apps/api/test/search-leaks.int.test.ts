import { InstrumentSearchResults, type LabRoom, Submission } from '@labsafe/shared';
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
type Item = InstrumentSearchResults['items'][number];

describe('GET /api/instruments never leaks unapproved or deleted content (S06.1)', () => {
  let app: INestApplication;
  let author: SignedIn;
  let admin: SignedIn;
  let pending: SignedIn;
  let rejected: SignedIn;
  let labRoomId: string;
  let liveRoom: LabRoom;
  let updateRoom: LabRoom;
  let page: PublishedPage;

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
    pending = await createSignedInUser(app, { email: 'pending@lab.test', status: 'PENDING' });
    rejected = await createSignedInUser(app, { email: 'rejected@lab.test', status: 'REJECTED' });
    labRoomId = await firstLabRoomId(app);
    const rooms: LabRoom[] = await app
      .get(DataSource)
      .query('SELECT id, code, name FROM lab_rooms ORDER BY code');
    liveRoom = rooms[0]!;
    updateRoom = rooms[1]!;
    page = await publishPage(app, author, admin.cookie, { model: 'R-300' });
    await publishPage(app, author, admin.cookie, {
      name: 'Fume hood',
      manufacturer: 'Köttermann',
      model: null,
    });
  });

  const http = () => request(app.getHttpServer());

  /**
   * Searches `query` as an anonymous visitor, a pending and a rejected account, the page's
   * contributor author and an admin; expects five identical 200 bodies and returns the items.
   */
  async function searchAsEveryone(query = ''): Promise<Item[]> {
    const cookies = [undefined, pending.cookie, rejected.cookie, author.cookie, admin.cookie];
    const bodies: unknown[] = [];
    for (const cookie of cookies) {
      const call = http().get(`/api/instruments${query}`);
      const response = await (cookie ? call.set('Cookie', cookie) : call);
      expect(response.status).toBe(200);
      bodies.push(response.body);
    }
    for (const body of bodies.slice(1)) {
      expect(body).toEqual(bodies[0]);
    }
    return InstrumentSearchResults.parse(bodies[0]).items;
  }

  const q = (text: string) => `?q=${encodeURIComponent(text)}`;
  const names = (items: Item[]) => items.map((item) => item.name);
  const ofPage = (items: Item[]) => items.find((item) => item.slug === page.slug);

  /** Live filter values of `validPage` / the published rotary page. */
  const liveFilters = {
    category: 'SEPARATION_EVAPORATION',
    hazardLevel: 'MEDIUM',
    hazard: 'HOT_SURFACE',
    protectiveEquipment: 'SAFETY_GLASSES',
  } as const;

  /** Values only the pending/rejected filter update holds (each differs from the live version). */
  const updateOnlyFilters = {
    category: 'HEATING_THERMAL',
    hazardLevel: 'HIGH',
    hazard: 'LASER',
    protectiveEquipment: 'FACE_SHIELD',
  } as const;

  function updateOnlyQueries(): string[] {
    return [
      `?category=${updateOnlyFilters.category}`,
      `?labRoomId=${updateRoom.id}`,
      `?hazardLevel=${updateOnlyFilters.hazardLevel}`,
      `?hazard=${updateOnlyFilters.hazard}`,
      `?protectiveEquipment=${updateOnlyFilters.protectiveEquipment}`,
    ];
  }

  function liveQueries(): string[] {
    return [
      `?category=${liveFilters.category}`,
      `?labRoomId=${liveRoom.id}`,
      `?hazardLevel=${liveFilters.hazardLevel}`,
      `?hazard=${liveFilters.hazard}`,
      `?protectiveEquipment=${liveFilters.protectiveEquipment}`,
    ];
  }

  /** New and live value of one filter together (category). */
  const combinedCategoryQuery = `?category=${updateOnlyFilters.category}&category=${liveFilters.category}`;

  /** The author's update of `page`: new name, manufacturer, hazard level and photo. */
  async function suggestRename(): Promise<Submission> {
    const photoId = await insertPhoto(app, author.id);
    const response = await http()
      .post(`/api/instruments/${page.slug}/updates`)
      .set('Cookie', author.cookie)
      .send({
        ...validPage({ photoId, labRoomId }),
        name: 'Vacuum concentrator',
        manufacturer: 'Heidolph',
        model: 'R-300',
        hazardLevel: 'HIGH',
      });
    expect(response.status).toBe(201);
    return Submission.parse(response.body);
  }

  /**
   * Update that changes category, lab room, hazard level, one hazard type and one PPE item
   * so every filter has a value only the update holds.
   */
  async function suggestFilterUpdate(): Promise<Submission> {
    const photoId = await insertPhoto(app, author.id);
    const response = await http()
      .post(`/api/instruments/${page.slug}/updates`)
      .set('Cookie', author.cookie)
      .send({
        ...validPage({ photoId, labRoomId: updateRoom.id }),
        model: 'R-300',
        category: updateOnlyFilters.category,
        hazardLevel: updateOnlyFilters.hazardLevel,
        hazards: [{ type: updateOnlyFilters.hazard, note: 'Class 3B beam.' }],
        noSignificantHazards: false,
        pictograms: [],
        protectiveEquipment: [{ item: updateOnlyFilters.protectiveEquipment, note: null }],
        standardLabAttireOnly: false,
      });
    expect(response.status).toBe(201);
    return Submission.parse(response.body);
  }

  async function submitNew(name: string): Promise<Submission> {
    const photoId = await insertPhoto(app, author.id);
    const response = await http()
      .post('/api/submissions')
      .set('Cookie', author.cookie)
      .send({ ...validPage({ photoId, labRoomId }), name, manufacturer: null, model: null });
    expect(response.status).toBe(201);
    return Submission.parse(response.body);
  }

  async function approve(id: string, version: number): Promise<void> {
    const response = await http()
      .post(`/api/admin/submissions/${id}/approve`)
      .set('Cookie', admin.cookie)
      .send({ version });
    expect(response.status).toBe(200);
  }

  async function reject(id: string): Promise<void> {
    const response = await http()
      .post(`/api/admin/submissions/${id}/reject`)
      .set('Cookie', admin.cookie)
      .send({ note: 'Please keep the old name.' });
    expect(response.status).toBe(200);
  }

  async function requestDeletion(): Promise<void> {
    const response = await http()
      .post(`/api/instruments/${page.slug}/deletion-request`)
      .set('Content-Type', 'application/json')
      .set('Cookie', author.cookie);
    expect(response.status).toBe(201);
  }

  async function deletePage(): Promise<void> {
    const response = await http()
      .delete(`/api/admin/instruments/${page.slug}`)
      .set('Content-Type', 'application/json')
      .set('Cookie', admin.cookie);
    expect(response.status).toBe(200);
  }

  /** What "rotary" must show while the first version is live. */
  function liveRow(): Partial<Item> {
    return {
      slug: page.slug,
      name: 'Rotary evaporator',
      photoId: page.photoId,
      hazardLevel: 'MEDIUM',
      labRoom: liveRoom,
    };
  }

  async function expectOnlyLiveVersion(update: Submission): Promise<void> {
    expect(await searchAsEveryone(q('vacuum concentrator'))).toEqual([]);
    expect(await searchAsEveryone(q('heidolph'))).toEqual([]);
    const rotary = await searchAsEveryone(q('rotary'));
    expect(rotary).toHaveLength(1);
    expect(rotary[0]).toMatchObject(liveRow());
    expect(rotary[0]!.photoId).not.toBe(update.content.photoId);
    expect(rotary[0]!.hazardLevel).not.toBe(update.content.hazardLevel);
    const all = await searchAsEveryone();
    expect(names(all)).toEqual(['Fume hood', 'Rotary evaporator']);
    expect(JSON.stringify(all)).not.toContain(update.content.photoId);
  }

  /**
   * While an update is pending or rejected: update-only filter values find nothing for our
   * page; live values and new+live together list the live row exactly once.
   */
  async function expectFiltersShowOnlyLiveVersion(update: Submission): Promise<void> {
    for (const query of updateOnlyQueries()) {
      expect(ofPage(await searchAsEveryone(query))).toBeUndefined();
    }
    for (const query of liveQueries()) {
      const row = ofPage(await searchAsEveryone(query));
      expect(row).toMatchObject(liveRow());
      expect(row!.photoId).not.toBe(update.content.photoId);
      expect(row!.hazardLevel).not.toBe(update.content.hazardLevel);
      expect(row!.labRoom.id).not.toBe(update.content.labRoomId);
    }
    const combined = await searchAsEveryone(combinedCategoryQuery);
    const matches = combined.filter((item) => item.slug === page.slug);
    expect(matches).toHaveLength(1);
    expect(matches[0]).toMatchObject(liveRow());
  }

  describe('a pending update', () => {
    it('S06.1 AC7 its new name and manufacturer find nothing; "rotary" shows the live name, photo and hazard level to every caller', async () => {
      const update = await suggestRename();

      await expectOnlyLiveVersion(update);
    });

    it('S06.1 AC7 the same holds after the admin rejects the update', async () => {
      const update = await suggestRename();
      await reject(update.id);

      await expectOnlyLiveVersion(update);
    });
  });

  describe('new pages that are not approved', () => {
    it('S06.1 AC8 a pending and a rejected new page are absent by name and from the list of all', async () => {
      await submitNew('Freeze dryer');
      const glove = await submitNew('Glove box');
      await reject(glove.id);

      expect(await searchAsEveryone(q('freeze dryer'))).toEqual([]);
      expect(await searchAsEveryone(q('glove box'))).toEqual([]);
      expect(await searchAsEveryone(q('freeze'))).toEqual([]);
      expect(await searchAsEveryone(q('glove'))).toEqual([]);
      expect(names(await searchAsEveryone())).toEqual(['Fume hood', 'Rotary evaporator']);
    });
  });

  describe('an approved update', () => {
    it('S06.1 AC9 the new name finds the page with the new photo and level; the old-only name and manufacturer do not', async () => {
      const update = await suggestRename();
      await approve(update.id, 1);

      const found = await searchAsEveryone(q('vacuum concentrator'));
      expect(found).toHaveLength(1);
      expect(found[0]).toMatchObject({
        slug: page.slug,
        name: 'Vacuum concentrator',
        photoId: update.content.photoId,
        hazardLevel: 'HIGH',
      });
      expect(await searchAsEveryone(q('heidolph'))).toEqual(found);
      expect(await searchAsEveryone(q('rotary'))).toEqual([]);
      expect(await searchAsEveryone(q('büchi'))).toEqual([]);
      expect(names(await searchAsEveryone())).toEqual(['Fume hood', 'Vacuum concentrator']);
    });
  });

  describe('deletion', () => {
    it('S06.1 AC10 a pending deletion request leaves the row exactly as before', async () => {
      const before = await searchAsEveryone(q('rotary'));
      const allBefore = await searchAsEveryone();
      expect(before).toHaveLength(1);

      await requestDeletion();

      expect(await searchAsEveryone(q('rotary'))).toEqual(before);
      expect(await searchAsEveryone()).toEqual(allBefore);
    });

    it('S06.1 AC10 a deleted page is absent by name and from the list of all', async () => {
      await deletePage();

      expect(await searchAsEveryone(q('rotary'))).toEqual([]);
      expect(await searchAsEveryone(q('büchi'))).toEqual([]);
      expect(names(await searchAsEveryone())).toEqual(['Fume hood']);
    });
  });

  describe('filters never leak unapproved or deleted content (S06.2)', () => {
    it('S06.2 AC5 a pending update is found by no update-only filter value; live and new+live show the live row once', async () => {
      const update = await suggestFilterUpdate();

      await expectFiltersShowOnlyLiveVersion(update);
    });

    it('S06.2 AC5 the same holds after the admin rejects the update', async () => {
      const update = await suggestFilterUpdate();
      await reject(update.id);

      await expectFiltersShowOnlyLiveVersion(update);
    });

    it('S06.2 AC5 a pending and a rejected new page are found by no filter value they have', async () => {
      const pendingBody = {
        ...validPage({ photoId: await insertPhoto(app, author.id), labRoomId: updateRoom.id }),
        name: 'Freeze dryer',
        manufacturer: null,
        model: null,
        category: updateOnlyFilters.category,
        hazardLevel: updateOnlyFilters.hazardLevel,
        hazards: [{ type: updateOnlyFilters.hazard, note: 'Beam.' }],
        noSignificantHazards: false,
        pictograms: [],
        protectiveEquipment: [{ item: updateOnlyFilters.protectiveEquipment, note: null }],
        standardLabAttireOnly: false,
      };
      const pendingResponse = await http()
        .post('/api/submissions')
        .set('Cookie', author.cookie)
        .send(pendingBody);
      expect(pendingResponse.status).toBe(201);

      const rejectedBody = {
        ...pendingBody,
        photoId: await insertPhoto(app, author.id),
        name: 'Glove box',
      };
      const rejectedResponse = await http()
        .post('/api/submissions')
        .set('Cookie', author.cookie)
        .send(rejectedBody);
      expect(rejectedResponse.status).toBe(201);
      await reject(Submission.parse(rejectedResponse.body).id);

      for (const query of updateOnlyQueries()) {
        expect(names(await searchAsEveryone(query))).toEqual([]);
      }
      expect(names(await searchAsEveryone())).toEqual(['Fume hood', 'Rotary evaporator']);
    });

    it('S06.2 AC5 after approval the page is found by its new filter values and not by values only the old version had', async () => {
      const update = await suggestFilterUpdate();
      await approve(update.id, 1);

      const newRow: Partial<Item> = {
        slug: page.slug,
        name: 'Rotary evaporator',
        photoId: update.content.photoId,
        hazardLevel: updateOnlyFilters.hazardLevel,
        labRoom: updateRoom,
      };

      for (const query of updateOnlyQueries()) {
        const row = ofPage(await searchAsEveryone(query));
        expect(row).toMatchObject(newRow);
      }

      for (const query of liveQueries()) {
        expect(ofPage(await searchAsEveryone(query))).toBeUndefined();
      }

      const combined = await searchAsEveryone(combinedCategoryQuery);
      const matches = combined.filter((item) => item.slug === page.slug);
      expect(matches).toHaveLength(1);
      expect(matches[0]).toMatchObject(newRow);
    });

    it('S06.2 AC5 a pending deletion request leaves every filter result exactly as before', async () => {
      const beforeByFilter = await Promise.all(
        [...liveQueries(), combinedCategoryQuery].map(async (query) => ({
          query,
          items: await searchAsEveryone(query),
        })),
      );

      await requestDeletion();

      for (const { query, items } of beforeByFilter) {
        expect(await searchAsEveryone(query)).toEqual(items);
      }
    });

    it('S06.2 AC5 a deleted page is found by no live filter value', async () => {
      await deletePage();

      for (const query of liveQueries()) {
        expect(ofPage(await searchAsEveryone(query))).toBeUndefined();
      }
      expect(names(await searchAsEveryone())).toEqual(['Fume hood']);
    });
  });
});
