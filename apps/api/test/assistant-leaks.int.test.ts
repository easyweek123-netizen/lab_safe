import { AssistantReply, type AssistantSource, Submission } from '@labsafe/shared';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AssistantTools,
  NO_PUBLISHED_PAGE,
  NO_SEARCH_RESULT,
} from '../src/modules/assistant/assistant-tools';
import { LLM_PROVIDER, type LlmProvider } from '../src/modules/assistant/llm/llm-provider';
import { slugify } from '../src/modules/instruments/slug';
import { createSignedInUser } from './auth-helpers';
import { createTestApp, resetTables } from './helpers';
import {
  firstLabRoomId,
  insertPhoto,
  type PublishedPage,
  publishPage,
  validPage,
} from './page-helpers';

type SignedIn = { id: string; cookie: string };

/** Words of the live page that no other version or page has (checked once it is replaced). */
const LIVE = {
  name: 'Rotary evaporator Oldvexa',
  ppeNote: 'Change the Oldglimmer gloves after a spill.',
  doNot: 'Do not tilt the Oldpraxis flask.',
  words: ['Oldvexa', 'Oldglimmer', 'Oldpraxis'],
} as const;

/** Words only the author's update holds: name, a new PPE item with a note, the Do NOT text. */
const UPDATE = {
  name: 'Quorvex Zintrapod',
  ppeItem: 'FACE_SHIELD',
  ppeLabel: 'Face shield',
  ppeNote: 'Lower the Flumbrix visor first.',
  doNot: 'Do not leave the Glavernot lever open.',
  words: ['Quorvex', 'Zintrapod', 'Flumbrix', 'Glavernot'],
} as const;

/** The admin's rejection note of the update (S07.2 AC2). */
const REJECTION_NOTE = 'Please keep the Snorkwhistle wording.';
const NOTE_WORDS = ['Snorkwhistle'];

/** New pages that are never approved (S07.2 AC4). */
const PENDING_NEW = {
  name: 'Pendrix kiln',
  description: 'Fires Pendmoor ceramics.',
  doNot: 'Do not open the Pendquill door hot.',
  words: ['Pendrix', 'Pendmoor', 'Pendquill'],
} as const;
const REJECTED_NEW = {
  name: 'Rejvanta glove box',
  description: 'Holds Rejmolt samples under argon.',
  doNot: 'Do not pierce the Rejtusk gloves.',
  words: ['Rejvanta', 'Rejmolt', 'Rejtusk'],
} as const;

describe('POST /api/assistant/ask uses only approved, live content (S07.2)', () => {
  let app: INestApplication;
  let tools: AssistantTools;
  let author: SignedIn;
  let admin: SignedIn;
  let pending: SignedIn;
  let rejected: SignedIn;
  let labRoomId: string;
  let page: PublishedPage;
  let fumeHood: PublishedPage;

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
      name: 'Anna Admin',
      email: 'admin@lab.test',
      role: 'ADMIN',
      status: 'APPROVED',
    });
    pending = await createSignedInUser(app, { email: 'pending@lab.test', status: 'PENDING' });
    rejected = await createSignedInUser(app, { email: 'rejected@lab.test', status: 'REJECTED' });
    labRoomId = await firstLabRoomId(app);
    page = await publishPage(app, author, admin.cookie, liveOverrides());
    fumeHood = await publishPage(app, author, admin.cookie, {
      name: 'Fume hood',
      manufacturer: null,
      model: null,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const http = () => request(app.getHttpServer());

  function liveOverrides() {
    return {
      name: LIVE.name,
      manufacturer: null,
      model: null,
      protectiveEquipment: [
        { item: 'SAFETY_GLASSES', note: null },
        { item: 'CHEMICAL_RESISTANT_GLOVES', note: LIVE.ppeNote },
      ],
      doNot: LIVE.doNot,
    };
  }

  /** The author's update of `page`, changing the name, one PPE item and the Do NOT text. */
  async function suggestUpdate(): Promise<Submission> {
    const photoId = await insertPhoto(app, author.id);
    const response = await http()
      .post(`/api/instruments/${page.slug}/updates`)
      .set('Cookie', author.cookie)
      .send({
        ...validPage({ photoId, labRoomId }),
        ...liveOverrides(),
        name: UPDATE.name,
        protectiveEquipment: [
          { item: 'SAFETY_GLASSES', note: null },
          { item: UPDATE.ppeItem, note: UPDATE.ppeNote },
        ],
        doNot: UPDATE.doNot,
      });
    expect(response.status).toBe(201);
    return Submission.parse(response.body);
  }

  async function submitNew(overrides: Record<string, unknown>): Promise<Submission> {
    const photoId = await insertPhoto(app, author.id);
    const response = await http()
      .post('/api/submissions')
      .set('Cookie', author.cookie)
      .send({
        ...validPage({ photoId, labRoomId }),
        manufacturer: null,
        model: null,
        ...overrides,
      });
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

  async function reject(id: string, note: string): Promise<void> {
    const response = await http()
      .post(`/api/admin/submissions/${id}/reject`)
      .set('Cookie', admin.cookie)
      .send({ note });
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

  /**
   * Everything the server gives the model while `run` asks its questions: the system prompt and
   * every tool result, from a spy on `LlmProvider.complete` that keeps the fake's behaviour. The
   * user's question and the model's own tool calls are left out, since they hold the words asked.
   */
  async function givenToModel(run: () => Promise<void>): Promise<string> {
    const model = vi.spyOn(app.get<LlmProvider>(LLM_PROVIDER), 'complete');
    try {
      await run();
      expect(model).toHaveBeenCalled();
      const given = new Set<string>();
      for (const [llmRequest] of model.mock.calls) {
        for (const message of llmRequest.messages) {
          if (message.role === 'system' || message.role === 'tool') given.add(message.content);
        }
      }
      return [...given].join('\n');
    } finally {
      model.mockRestore();
    }
  }

  /**
   * Asks `question` as an anonymous visitor, a pending and a rejected account, the page's
   * contributor author and an admin; expects five identical 200 bodies and returns the reply.
   */
  async function askAsEveryone(question: string): Promise<AssistantReply> {
    const cookies = [undefined, pending.cookie, rejected.cookie, author.cookie, admin.cookie];
    const bodies: string[] = [];
    for (const cookie of cookies) {
      const call = http().post('/api/assistant/ask').set('Content-Type', 'application/json');
      if (cookie !== undefined) call.set('Cookie', cookie);
      const response = await call.send(JSON.stringify({ question }));
      expect(response.status).toBe(200);
      bodies.push(response.text);
    }
    expect(new Set(bodies).size).toBe(1);
    return AssistantReply.parse(JSON.parse(bodies[0]!));
  }

  const sourcesOf = (reply: AssistantReply): AssistantSource[] =>
    reply.status === 'answered' ? reply.sources : [];

  function expectNoneOf(text: string, words: readonly string[]): void {
    const lower = text.toLowerCase();
    for (const word of words) {
      expect(lower, `"${word}" must not appear`).not.toContain(word.toLowerCase());
    }
  }

  /**
   * `text` with the page's address blanked: the slug is fixed at first publication and so keeps
   * the first name's words after a renaming update is approved (E04-D3, E05).
   */
  const withoutSlug = (text: string) => text.replaceAll(page.slug, '<slug>');

  /** The two live pages' links, as the assistant may give them while the update is not live. */
  function liveSources(): AssistantSource[] {
    return [
      { slug: page.slug, name: LIVE.name },
      { slug: fumeHood.slug, name: 'Fume hood' },
    ];
  }

  /** Questions using the update's words (and the live name, so the live page can be linked). */
  function updateQuestions(extraWords: readonly string[] = []): string[] {
    return [
      `What is the ${UPDATE.name}?`,
      `Rotary evaporator ${UPDATE.name}: which gloves?`,
      `Do I need a ${UPDATE.ppeLabel} with the Flumbrix visor?`,
      `Rotary evaporator: do I need the Flumbrix visor?`,
      `Can I leave the Glavernot lever open?`,
      `Rotary evaporator: Do not leave the Glavernot lever open?`,
      ...extraWords.map((word) => `Rotary evaporator ${word}?`),
    ];
  }

  /**
   * S07.2 AC1/AC2: while the update is pending or rejected, no reply, tool result or model
   * input has its words (or `forbidden`), and every link is a live page with its live name.
   */
  async function expectOnlyLiveVersion(
    liveText: string,
    forbidden: readonly string[],
  ): Promise<void> {
    const words = [...UPDATE.words, UPDATE.ppeLabel, ...forbidden];
    const replies: AssistantReply[] = [];
    const given = await givenToModel(async () => {
      for (const question of updateQuestions(forbidden)) {
        replies.push(await askAsEveryone(question));
      }
    });

    for (const reply of replies) {
      expectNoneOf(JSON.stringify(reply), words);
      for (const source of sourcesOf(reply)) {
        expect(liveSources()).toContainEqual(source);
      }
    }
    // The live page is still found by its live name, and linked with it.
    expect(replies.some((reply) => sourcesOf(reply).some((s) => s.slug === page.slug))).toBe(true);
    expectNoneOf(given, words);

    for (const word of words) {
      expect(await tools.searchSafetyPages({ query: word })).toStrictEqual({
        text: NO_SEARCH_RESULT,
        results: [],
      });
    }
    const read = await tools.getSafetyPage({ slug: page.slug });
    expect(read.source).toStrictEqual({ slug: page.slug, name: LIVE.name });
    expect(read.text).toBe(liveText);
    expectNoneOf(read.text, words);
  }

  describe('a pending update', () => {
    it('S07.2 AC1 its new name, PPE item and Do NOT words are in no reply, tool result or model input, for every caller', async () => {
      const liveText = (await tools.getSafetyPage({ slug: page.slug })).text;
      expect(liveText).toContain(LIVE.doNot);

      await suggestUpdate();

      await expectOnlyLiveVersion(liveText, []);
    });
  });

  describe('a rejected update', () => {
    it("S07.2 AC2 the same holds after the admin rejects it, and the note's text is in nothing the model is given", async () => {
      const liveText = (await tools.getSafetyPage({ slug: page.slug })).text;
      const update = await suggestUpdate();
      await reject(update.id, REJECTION_NOTE);

      await expectOnlyLiveVersion(liveText, NOTE_WORDS);
    });
  });

  describe('new pages that are not approved', () => {
    it('S07.2 AC4 a pending and a rejected new page are never found, read or linked, also when cited by their would-be slug', async () => {
      await submitNew({
        name: PENDING_NEW.name,
        description: PENDING_NEW.description,
        doNot: PENDING_NEW.doNot,
      });
      const glove = await submitNew({
        name: REJECTED_NEW.name,
        description: REJECTED_NEW.description,
        doNot: REJECTED_NEW.doNot,
      });
      await reject(glove.id, 'Please add the model.');

      for (const unapproved of [PENDING_NEW, REJECTED_NEW]) {
        const slug = slugify(unapproved.name);
        const questions = [
          `What is the ${unapproved.name}?`,
          unapproved.description,
          unapproved.doNot,
          `Rotary evaporator ${unapproved.name} [[fake:cite=${slug}]]`,
          `${unapproved.name} [[fake:cite=${slug}]]`,
        ];
        const replies: AssistantReply[] = [];
        const given = await givenToModel(async () => {
          for (const question of questions) replies.push(await askAsEveryone(question));
        });

        for (const reply of replies) {
          expectNoneOf(JSON.stringify(reply), [...unapproved.words, slug]);
          for (const source of sourcesOf(reply)) {
            expect(liveSources()).toContainEqual(source);
          }
        }
        expectNoneOf(given, [...unapproved.words, slug]);

        for (const query of [unapproved.name, unapproved.description, unapproved.doNot]) {
          expect((await tools.searchSafetyPages({ query })).results).not.toContainEqual(
            expect.objectContaining({ name: unapproved.name }),
          );
        }
        for (const word of unapproved.words) {
          expect((await tools.searchSafetyPages({ query: word })).results).toEqual([]);
        }
        expect(await tools.getSafetyPage({ slug })).toStrictEqual({
          text: NO_PUBLISHED_PAGE,
          source: null,
        });
      }
    });
  });

  describe('an approved update', () => {
    it('S07.2 AC5 the new name and Do NOT words find, read and link the page with the new name; old-only words are in nothing the assistant searches or reads', async () => {
      const update = await suggestUpdate();
      await approve(update.id, 1);
      const newSource: AssistantSource = { slug: page.slug, name: UPDATE.name };

      for (const word of UPDATE.words) {
        expect((await tools.searchSafetyPages({ query: word })).results).toStrictEqual([newSource]);
      }
      const read = await tools.getSafetyPage({ slug: page.slug });
      expect(read.source).toStrictEqual(newSource);
      expect(read.text).toContain(`Name: ${UPDATE.name}`);
      expect(read.text).toContain(`Do NOT: ${UPDATE.doNot}`);
      expect(read.text).toContain(`- ${UPDATE.ppeLabel}: ${UPDATE.ppeNote}`);
      expectNoneOf(withoutSlug(read.text), [...LIVE.words, 'Chemical-resistant gloves']);

      const byName = await askAsEveryone(`What must I know about the ${UPDATE.name}?`);
      expect(byName).toMatchObject({ status: 'answered', sources: [newSource] });
      const byDoNot = await askAsEveryone(`Can I leave the Glavernot lever open?`);
      expect(byDoNot).toMatchObject({ status: 'answered', sources: [newSource] });
      if (byDoNot.status === 'answered') expect(byDoNot.answer).toContain(UPDATE.doNot);

      const oldReplies: AssistantReply[] = [];
      const given = await givenToModel(async () => {
        for (const question of [
          `What is the ${LIVE.name}?`,
          `Which Oldglimmer gloves do I need?`,
          `Can I tilt the Oldpraxis flask?`,
          `Quorvex: can I tilt the Oldpraxis flask?`,
        ]) {
          oldReplies.push(await askAsEveryone(question));
        }
      });
      for (const reply of oldReplies) {
        expectNoneOf(withoutSlug(JSON.stringify(reply)), LIVE.words);
        for (const source of sourcesOf(reply)) {
          expect([newSource, { slug: fumeHood.slug, name: 'Fume hood' }]).toContainEqual(source);
        }
      }
      expectNoneOf(withoutSlug(given), LIVE.words);
      for (const word of LIVE.words) {
        expect((await tools.searchSafetyPages({ query: word })).results).toEqual([]);
      }
    });
  });

  describe('deletion', () => {
    const questions = [
      'Rotary evaporator: which gloves do I need?',
      'Can I tilt the Oldpraxis flask?',
      'Which Oldglimmer gloves do I need?',
    ];
    const queries = ['Rotary evaporator', 'Oldvexa', 'Oldglimmer', 'Oldpraxis', 'gloves'];

    async function snapshot() {
      const searches: string[] = [];
      for (const query of queries) searches.push((await tools.searchSafetyPages({ query })).text);
      const read = await tools.getSafetyPage({ slug: page.slug });
      const replies: string[] = [];
      for (const question of questions) replies.push(JSON.stringify(await askAsEveryone(question)));
      return { searches, read, replies };
    }

    it('S07.2 AC6 a pending deletion request leaves search, read and replies byte for byte as before', async () => {
      const before = await snapshot();
      expect(before.read.source).toStrictEqual({ slug: page.slug, name: LIVE.name });
      for (const reply of before.replies) {
        expect(sourcesOf(AssistantReply.parse(JSON.parse(reply)))).toContainEqual({
          slug: page.slug,
          name: LIVE.name,
        });
      }

      await requestDeletion();

      expect(await snapshot()).toStrictEqual(before);
    });

    it('S07.2 AC7 after the admin deletes a linked page it is not found, read or linked for anyone, also when cited', async () => {
      const first = await askAsEveryone(questions[0]!);
      expect(sourcesOf(first)).toContainEqual({ slug: page.slug, name: LIVE.name });

      await deletePage();

      const replies: AssistantReply[] = [];
      const given = await givenToModel(async () => {
        for (const question of [
          ...questions,
          `${questions[0]!} [[fake:cite=${page.slug}]]`,
          `Fume hood: which gloves? [[fake:cite=${page.slug}]]`,
        ]) {
          replies.push(await askAsEveryone(question));
        }
      });
      for (const reply of replies) {
        expect(JSON.stringify(reply)).not.toContain(page.slug);
        expectNoneOf(JSON.stringify(reply), LIVE.words);
        for (const source of sourcesOf(reply)) {
          expect(source).toStrictEqual({ slug: fumeHood.slug, name: 'Fume hood' });
        }
      }
      expect(given).not.toContain(page.slug);
      expectNoneOf(given, LIVE.words);

      for (const query of queries) {
        const { results } = await tools.searchSafetyPages({ query });
        expect(results.map((result) => result.slug)).not.toContain(page.slug);
      }
      expect(await tools.getSafetyPage({ slug: page.slug })).toStrictEqual({
        text: NO_PUBLISHED_PAGE,
        source: null,
      });
    });
  });
});
