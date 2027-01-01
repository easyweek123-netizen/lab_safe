import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AssistantTools } from '../src/modules/assistant/assistant-tools';
import { createSignedInUser } from './auth-helpers';
import { createTestApp, resetTables } from './helpers';
import { firstLabRoomId, insertPhoto, publishPage, validPage } from './page-helpers';

type SignedIn = { id: string; cookie: string };

describe('AssistantTools: search_safety_pages and get_safety_page (S07.1 AC4)', () => {
  let app: INestApplication;
  let tools: AssistantTools;
  let author: SignedIn;
  let admin: SignedIn;

  beforeAll(async () => {
    app = await createTestApp({ COOKIE_SECURE: 'false' });
    tools = app.get(AssistantTools);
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
      name: 'Anna Approver',
      email: 'admin@lab.test',
      role: 'ADMIN',
      status: 'APPROVED',
    });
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

  /** Submits a new page and leaves it pending; returns the revision id. */
  async function submitNew(overrides: Record<string, unknown>): Promise<string> {
    const photoId = await insertPhoto(app, author.id);
    const labRoomId = await firstLabRoomId(app);
    const response = await http()
      .post('/api/submissions')
      .set('Cookie', author.cookie)
      .send({ ...validPage({ photoId, labRoomId }), ...overrides });
    expect(response.status).toBe(201);
    return (response.body as { id: string }).id;
  }

  async function rejectNew(overrides: Record<string, unknown>): Promise<void> {
    const id = await submitNew(overrides);
    const response = await http()
      .post(`/api/admin/submissions/${id}/reject`)
      .set('Cookie', admin.cookie)
      .send({ note: 'Please add the model.' });
    expect(response.status).toBe(200);
  }

  const names = async (query: string) =>
    (await tools.searchSafetyPages({ query })).results.map((result) => result.name);

  describe('search_safety_pages', () => {
    it('S07.1 AC4 ranks a match in the name or manufacturer above one only in the text, then by name', async () => {
      await publish('Alpha mixer', { doNot: 'Do not let the zebra near it.' });
      await publish('Centrifuge Zebra');
      await publish('Beta oven', { manufacturer: 'Zebra Instruments' });
      await publish('Delta bath');

      expect(await names('zebra')).toEqual(['Beta oven', 'Centrifuge Zebra', 'Alpha mixer']);
    });

    it('S07.1 AC4 returns at most 5 { slug, name }, matching any word of the query', async () => {
      for (const name of ['Kestrel F', 'Kestrel E', 'Kestrel D', 'Kestrel C', 'Kestrel B']) {
        await publish(name);
      }
      const first = await publish('Kestrel A');
      await publish('Osprey oven');

      const { results, text } = await tools.searchSafetyPages({ query: 'osprey kestrel' });

      expect(results.map((result) => result.name)).toEqual([
        'Kestrel A',
        'Kestrel B',
        'Kestrel C',
        'Kestrel D',
        'Kestrel E',
      ]);
      expect(results[0]).toStrictEqual({ slug: first.slug, name: 'Kestrel A' });
      expect(JSON.parse(text)).toEqual(results);
      expect(await names('osprey penguin')).toEqual(['Osprey oven']);
    });

    it('S07.1 AC4 matches a word that only a guideline section has', async () => {
      await publish('Gamma press', { safeOperation: 'Wait for the quokka light before pressing.' });
      await publish('Omega press');

      expect(await names('When does the quokka light come on?')).toEqual(['Gamma press']);
    });

    it('S07.1 AC4 matches a PPE item by its words and by its note, and a hazard note', async () => {
      await publish('Sonic bath', {
        protectiveEquipment: [{ item: 'HEARING_PROTECTION', note: 'Foam wombat plugs.' }],
        hazards: [{ type: 'NOISE', note: 'Loud platypus whine above 40 kHz.' }],
      });
      await publish('Quiet scale');

      expect(await names('hearing protection')).toEqual(['Sonic bath']);
      expect(await names('wombat')).toEqual(['Sonic bath']);
      expect(await names('platypus')).toEqual(['Sonic bath']);
    });

    it('S07.1 AC4 never returns a pending or a rejected new page', async () => {
      await publish('Visible kiln');
      await submitNew({ name: 'Pending narwhal kiln', doNot: 'Do not feed the axolotl.' });
      await rejectNew({ name: 'Rejected narwhal kiln', doNot: 'Do not feed the axolotl.' });

      expect(await names('narwhal')).toEqual([]);
      expect(await names('axolotl')).toEqual([]);
      expect(await names('kiln')).toEqual(['Visible kiln']);
    });

    it('S07.1 AC4 finds nothing for a query of only stop words', async () => {
      await publish('The oven', { doNot: 'Do not do it.' });

      const result = await tools.searchSafetyPages({ query: 'the and of it' });

      expect(result.results).toEqual([]);
      expect(result.text).toBe('No published safety page matches this search.');
    });

    it('S07.1 AC4 binds the query, so SQL or tsquery syntax is just words', async () => {
      await publish('Lambda oven');

      expect(await names("lambda' OR 1=1 --")).toEqual(['Lambda oven']);
      expect(await names('!lambda & | :* (')).toEqual(['Lambda oven']);
    });

    it.each([
      ['an empty query', { query: '' }],
      ['only spaces', { query: '   ' }],
      ['a query over 200 characters', { query: 'a'.repeat(201) }],
      ['a missing query', {}],
      ['a number', { query: 5 }],
      ['no object', 'lambda'],
    ])('S07.1 AC4 answers %s with a short error and no results', async (_case, args) => {
      const result = await tools.searchSafetyPages(args);

      expect(result.results).toEqual([]);
      expect(result.text).toBe('Invalid arguments: "query" must be text of 1 to 200 characters.');
    });
  });

  describe('get_safety_page', () => {
    it('S07.1 AC4 reads the live version as text with its slug and name, and nothing private', async () => {
      const page = await publish('Hot plate stirrer Rhine', {
        protectiveEquipment: [{ item: 'HEAT_RESISTANT_GLOVES', note: null }],
      });

      const result = await tools.getSafetyPage({ slug: page.slug });

      expect(result.source).toEqual({ slug: page.slug, name: 'Hot plate stirrer Rhine' });
      expect(result.text).toContain('Name: Hot plate stirrer Rhine');
      expect(result.text).toContain('- Heat-resistant gloves');
      expect(result.text).toContain('Do NOT: Do not heat a closed system.');
      for (const secret of [
        'Anna Approver',
        'admin@lab.test',
        'Ada Author',
        'author@lab.test',
        page.photoId,
        page.revisionId,
        page.instrumentId,
      ]) {
        expect(result.text).not.toContain(secret);
      }
    });

    it('S07.1 AC4 reads an unknown slug as "No published safety page has this address."', async () => {
      const result = await tools.getSafetyPage({ slug: 'no-such-page' });

      expect(result).toEqual({
        text: 'No published safety page has this address.',
        source: null,
      });
    });

    it('S07.1 AC4 reads a pending and a rejected new page as not published', async () => {
      const pendingId = await submitNew({ name: 'Pending ibis' });
      await rejectNew({ name: 'Rejected ibis' });

      for (const slug of ['pending-ibis', 'rejected-ibis', pendingId]) {
        expect(await tools.getSafetyPage({ slug })).toEqual({
          text: 'No published safety page has this address.',
          source: null,
        });
      }
    });

    it.each([
      ['an empty slug', { slug: '' }],
      ['a slug over 200 characters', { slug: 'a'.repeat(201) }],
      ['a missing slug', {}],
      ['a number', { slug: 7 }],
    ])('S07.1 AC4 answers %s with a short error and reads nothing', async (_case, args) => {
      expect(await tools.getSafetyPage(args)).toEqual({
        text: 'Invalid arguments: "slug" must be a safety page address.',
        source: null,
      });
    });
  });
});
