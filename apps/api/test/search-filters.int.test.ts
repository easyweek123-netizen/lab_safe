import { ErrorResponse, InstrumentSearchResults, type LabRoom } from '@labsafe/shared';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createSignedInUser } from './auth-helpers';
import { createTestApp, resetTables } from './helpers';
import { firstLabRoomId, publishPage } from './page-helpers';

type SignedIn = { id: string; cookie: string };

describe('GET /api/instruments: search filters (S06.2)', () => {
  let app: INestApplication;
  let author: SignedIn;
  let admin: SignedIn;
  let rooms: LabRoom[];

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
    rooms = await app.get(DataSource).query('SELECT id, code, name FROM lab_rooms ORDER BY code');
  });

  const http = () => request(app.getHttpServer());

  function publish(name: string, overrides: Record<string, unknown> = {}) {
    return publishPage(app, author, admin.cookie, {
      name,
      manufacturer: null,
      model: null,
      ...overrides,
    });
  }

  async function search(query: string): Promise<InstrumentSearchResults> {
    const response = await http().get(`/api/instruments${query}`);
    expect(response.status).toBe(200);
    return InstrumentSearchResults.parse(response.body);
  }

  async function namesFor(query: string): Promise<string[]> {
    return (await search(query)).items.map((item) => item.name);
  }

  function expectValidationFailed(response: request.Response, parameter: string): void {
    expect(response.status).toBe(400);
    const body = ErrorResponse.parse(response.body);
    expect(body.code).toBe('VALIDATION_FAILED');
    expect(
      body.fields?.some(
        (field) => field.path === parameter || field.path.startsWith(`${parameter}.`),
      ),
    ).toBe(true);
    expect(response.body).not.toHaveProperty('items');
  }

  describe('matching pages (AC4)', () => {
    it('S06.2 AC4 filters by one category and by two categories (either)', async () => {
      await publish('Oven', { category: 'HEATING_THERMAL' });
      await publish('Pump', { category: 'PRESSURE_VACUUM' });
      await publish('Balance', { category: 'ANALYTICAL_SPECTROSCOPY' });

      expect(await namesFor('?category=HEATING_THERMAL')).toEqual(['Oven']);
      expect(await namesFor('?category=HEATING_THERMAL&category=PRESSURE_VACUUM')).toEqual([
        'Oven',
        'Pump',
      ]);
    });

    it('S06.2 AC4 filters by one lab room and by two lab rooms (either)', async () => {
      const [roomA, roomB, roomC] = rooms;
      await publish('In room A', { labRoomId: roomA!.id });
      await publish('In room B', { labRoomId: roomB!.id });
      await publish('In room C', { labRoomId: roomC!.id });

      expect(await namesFor(`?labRoomId=${roomA!.id}`)).toEqual(['In room A']);
      expect(await namesFor(`?labRoomId=${roomA!.id}&labRoomId=${roomB!.id}`)).toEqual([
        'In room A',
        'In room B',
      ]);
    });

    it('S06.2 AC4 filters by one hazard level and by two levels (either)', async () => {
      await publish('Low page', {
        hazardLevel: 'LOW',
        trainingRequired: false,
        trainingGivenBy: null,
      });
      await publish('Medium page', { hazardLevel: 'MEDIUM' });
      await publish('High page', { hazardLevel: 'HIGH' });

      expect(await namesFor('?hazardLevel=MEDIUM')).toEqual(['Medium page']);
      expect(await namesFor('?hazardLevel=MEDIUM&hazardLevel=HIGH')).toEqual([
        'High page',
        'Medium page',
      ]);
    });

    it('S06.2 AC4 matches hazard types with EXISTS: either value, both once, neither never; no-hazards page never', async () => {
      await publish('Laser only', {
        hazards: [{ type: 'LASER', note: 'Class 3B beam.' }],
        noSignificantHazards: false,
        pictograms: [],
      });
      await publish('UV only', {
        hazards: [{ type: 'UV_RADIATION', note: 'UV lamp.' }],
        noSignificantHazards: false,
        pictograms: [],
      });
      await publish('Laser and UV', {
        hazards: [
          { type: 'LASER', note: 'Class 3B beam.' },
          { type: 'UV_RADIATION', note: 'UV lamp.' },
        ],
        noSignificantHazards: false,
        pictograms: [],
      });
      await publish('Neither hazard', {
        hazards: [{ type: 'HOT_SURFACE', note: 'Hot plate.' }],
        noSignificantHazards: false,
        pictograms: ['FLAMMABLE'],
      });
      await publish('No significant hazards', {
        hazards: [],
        noSignificantHazards: true,
        pictograms: [],
      });

      expect(await namesFor('?hazard=LASER')).toEqual(['Laser and UV', 'Laser only']);
      expect(await namesFor('?hazard=LASER&hazard=UV_RADIATION')).toEqual([
        'Laser and UV',
        'Laser only',
        'UV only',
      ]);
      expect(await namesFor('?hazard=LASER&hazard=UV_RADIATION')).not.toContain('Neither hazard');
      expect(await namesFor('?hazard=LASER')).not.toContain('No significant hazards');
    });

    it('S06.2 AC4 matches protective equipment with EXISTS: either value, both once; attire-only never', async () => {
      await publish('Face shield only', {
        protectiveEquipment: [{ item: 'FACE_SHIELD', note: null }],
        standardLabAttireOnly: false,
      });
      await publish('Respirator only', {
        protectiveEquipment: [{ item: 'RESPIRATOR', note: null }],
        standardLabAttireOnly: false,
      });
      await publish('Face shield and respirator', {
        protectiveEquipment: [
          { item: 'FACE_SHIELD', note: null },
          { item: 'RESPIRATOR', note: null },
        ],
        standardLabAttireOnly: false,
      });
      await publish('Other PPE', {
        protectiveEquipment: [{ item: 'SAFETY_GLASSES', note: null }],
        standardLabAttireOnly: false,
      });
      await publish('Attire only', {
        protectiveEquipment: [],
        standardLabAttireOnly: true,
      });

      expect(await namesFor('?protectiveEquipment=FACE_SHIELD')).toEqual([
        'Face shield and respirator',
        'Face shield only',
      ]);
      expect(
        await namesFor('?protectiveEquipment=FACE_SHIELD&protectiveEquipment=RESPIRATOR'),
      ).toEqual(['Face shield and respirator', 'Face shield only', 'Respirator only']);
      expect(await namesFor('?protectiveEquipment=FACE_SHIELD')).not.toContain('Attire only');
    });

    it('S06.2 AC4 applies every filter and the text together; a duplicated value counts once', async () => {
      const [roomA, roomB] = rooms;
      await publish('Matching evaporator', {
        category: 'HEATING_THERMAL',
        labRoomId: roomA!.id,
        hazardLevel: 'HIGH',
        hazards: [{ type: 'LASER', note: 'Beam.' }],
        noSignificantHazards: false,
        pictograms: [],
        protectiveEquipment: [{ item: 'FACE_SHIELD', note: null }],
        standardLabAttireOnly: false,
      });
      await publish('Wrong category evaporator', {
        name: 'Wrong category evaporator',
        category: 'PRESSURE_VACUUM',
        labRoomId: roomA!.id,
        hazardLevel: 'HIGH',
        hazards: [{ type: 'LASER', note: 'Beam.' }],
        noSignificantHazards: false,
        pictograms: [],
        protectiveEquipment: [{ item: 'FACE_SHIELD', note: null }],
        standardLabAttireOnly: false,
      });
      await publish('Matching oven', {
        category: 'HEATING_THERMAL',
        labRoomId: roomA!.id,
        hazardLevel: 'HIGH',
        hazards: [{ type: 'LASER', note: 'Beam.' }],
        noSignificantHazards: false,
        pictograms: [],
        protectiveEquipment: [{ item: 'FACE_SHIELD', note: null }],
        standardLabAttireOnly: false,
      });
      await publish('Other room evaporator', {
        category: 'HEATING_THERMAL',
        labRoomId: roomB!.id,
        hazardLevel: 'HIGH',
        hazards: [{ type: 'LASER', note: 'Beam.' }],
        noSignificantHazards: false,
        pictograms: [],
        protectiveEquipment: [{ item: 'FACE_SHIELD', note: null }],
        standardLabAttireOnly: false,
      });

      const query =
        `?q=evaporator` +
        `&category=HEATING_THERMAL` +
        `&labRoomId=${roomA!.id}` +
        `&hazard=LASER` +
        `&protectiveEquipment=FACE_SHIELD` +
        `&hazardLevel=HIGH&hazardLevel=HIGH`;

      expect(await namesFor(query)).toEqual(['Matching evaporator']);
    });
  });

  describe('invalid filter values (AC6)', () => {
    it('S06.2 AC6 refuses category=LAB with 400 VALIDATION_FAILED on category', async () => {
      expectValidationFailed(await http().get('/api/instruments?category=LAB'), 'category');
    });

    it('S06.2 AC6 refuses a bad category next to a valid one', async () => {
      expectValidationFailed(
        await http().get('/api/instruments?category=HEATING_THERMAL&category=LAB'),
        'category',
      );
    });

    it('S06.2 AC6 refuses hazard=laser (wrong case)', async () => {
      expectValidationFailed(await http().get('/api/instruments?hazard=laser'), 'hazard');
    });

    it('S06.2 AC6 refuses hazardLevel=EXTREME', async () => {
      expectValidationFailed(
        await http().get('/api/instruments?hazardLevel=EXTREME'),
        'hazardLevel',
      );
    });

    it('S06.2 AC6 refuses protectiveEquipment=GLOVES', async () => {
      expectValidationFailed(
        await http().get('/api/instruments?protectiveEquipment=GLOVES'),
        'protectiveEquipment',
      );
    });

    it('S06.2 AC6 refuses labRoomId=not-a-uuid', async () => {
      expectValidationFailed(
        await http().get('/api/instruments?labRoomId=not-a-uuid'),
        'labRoomId',
      );
    });

    it('S06.2 AC6 refuses an unknown room id alone and next to a known one', async () => {
      const known = await firstLabRoomId(app);
      const unknown = '00000000-0000-4000-8000-000000000099';

      expectValidationFailed(
        await http().get(`/api/instruments?labRoomId=${unknown}`),
        'labRoomId',
      );
      expectValidationFailed(
        await http().get(`/api/instruments?labRoomId=${known}&labRoomId=${unknown}`),
        'labRoomId',
      );
    });

    it('S06.2 AC6 refuses an empty category value', async () => {
      expectValidationFailed(await http().get('/api/instruments?category='), 'category');
    });

    it('S06.2 AC6 refuses more than 50 values in one filter', async () => {
      const ids = Array.from(
        { length: 51 },
        (_, index) => `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
      );
      const query = `?${ids.map((id) => `labRoomId=${id}`).join('&')}`;
      expectValidationFailed(await http().get(`/api/instruments${query}`), 'labRoomId');
    });
  });
});
