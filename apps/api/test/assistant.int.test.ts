import { AssistantReply, ErrorResponse, QUESTION_MAX } from '@labsafe/shared';
import type { INestApplication } from '@nestjs/common';
import { Client } from 'pg';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { TEST_DATABASE_URL } from '../scripts/test-db-guard';
import { FakeLlmProvider } from '../src/modules/assistant/llm/fake-llm.provider';
import { LLM_PROVIDER, type LlmProvider } from '../src/modules/assistant/llm/llm-provider';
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

const RHINE_QUESTION = 'Which gloves do I need for the Hot plate stirrer Rhine?';

describe('POST /api/assistant/ask (S07.1)', () => {
  let app: INestApplication;
  let author: SignedIn;
  let admin: SignedIn;
  let rhine: PublishedPage;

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
      name: 'Anna Approver',
      email: 'admin@lab.test',
      role: 'ADMIN',
      status: 'APPROVED',
    });
    rhine = await publish('Hot plate stirrer Rhine', {
      protectiveEquipment: [{ item: 'HEAT_RESISTANT_GLOVES', note: null }],
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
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

  /** `POST /api/assistant/ask` with a JSON body, as the web's `apiSend` sends it. */
  function ask(body: unknown, cookie?: string) {
    const call = http().post('/api/assistant/ask').set('Content-Type', 'application/json');
    if (cookie !== undefined) call.set('Cookie', cookie);
    return call.send(JSON.stringify(body));
  }

  /** Asks `question` and returns the reply, checked against the shared contract. */
  async function reply(question: string, cookie?: string): Promise<AssistantReply> {
    const response = await ask({ question }, cookie);
    expect(response.status).toBe(200);
    return AssistantReply.parse(response.body);
  }

  function expectValidationFailedOnQuestion(response: request.Response): void {
    expect(response.status).toBe(400);
    const body = ErrorResponse.parse(response.body);
    expect(body.code).toBe('VALIDATION_FAILED');
    expect(body.fields?.map((field) => field.path)).toEqual(['question']);
  }

  /** Every `complete` call the model gets, recorded while it still answers. */
  function spyOnModel() {
    return vi.spyOn(app.get<LlmProvider>(LLM_PROVIDER), 'complete');
  }

  describe('answers', () => {
    it('S07.1 AC2 uses the stand-in model when AI_PROVIDER is fake', () => {
      expect(app.get(LLM_PROVIDER)).toBeInstanceOf(FakeLlmProvider);
    });

    it('S07.1 AC2 answers with the gloves and links the page read, with its live name', async () => {
      await publish('Centrifuge Danube');

      const response = await ask({ question: RHINE_QUESTION });

      expect(response.status).toBe(200);
      const body = AssistantReply.parse(response.body);
      expect(body.status).toBe('answered');
      if (body.status !== 'answered') return;
      expect(body.answer).toContain('Heat-resistant gloves');
      expect(body.sources).toStrictEqual([{ slug: rhine.slug, name: 'Hot plate stirrer Rhine' }]);
      expect(Object.keys(response.body as object).sort()).toEqual(['answer', 'sources', 'status']);
    });

    it('S07.1 AC3 answers unknown when no published page has a word of the question', async () => {
      const response = await ask({ question: 'How do I calibrate the quaggaphone?' });

      expect(response.status).toBe(200);
      expect(response.body).toStrictEqual({ status: 'unknown' });
    });
  });

  describe('sources the model was not allowed to cite', () => {
    it('S07.1 AC5 keeps a cited slug that was read in this question', async () => {
      expect(await reply(`${RHINE_QUESTION} [[fake:cite=${rhine.slug}]]`)).toMatchObject({
        status: 'answered',
        sources: [{ slug: rhine.slug, name: 'Hot plate stirrer Rhine' }],
      });
    });

    it('S07.1 AC5 drops a published slug that was not read in this question', async () => {
      const other = await publish('Centrifuge Danube');

      expect(await reply(`${RHINE_QUESTION} [[fake:cite=${other.slug}]]`)).toStrictEqual({
        status: 'unknown',
      });
    });

    it("S07.1 AC5 drops a pending page's id", async () => {
      const photoId = await insertPhoto(app, author.id);
      const labRoomId = await firstLabRoomId(app);
      const submitted = await http()
        .post('/api/submissions')
        .set('Cookie', author.cookie)
        .send({ ...validPage({ photoId, labRoomId }), name: 'Pending kiln' });
      expect(submitted.status).toBe(201);
      const pendingId = (submitted.body as { id: string }).id;

      expect(await reply(`${RHINE_QUESTION} [[fake:cite=${pendingId}]]`)).toStrictEqual({
        status: 'unknown',
      });
    });

    it("S07.1 AC5 drops a deleted page's slug", async () => {
      const deleted = await publish('Rhine water bath');
      const removed = await http()
        .delete(`/api/admin/instruments/${deleted.slug}`)
        .set('Cookie', admin.cookie)
        .set('Content-Type', 'application/json');
      expect(removed.status).toBeLessThan(300);

      expect(await reply(`${RHINE_QUESTION} [[fake:cite=${deleted.slug}]]`)).toStrictEqual({
        status: 'unknown',
      });
    });

    it('S07.1 AC5 drops an unknown slug', async () => {
      expect(await reply(`${RHINE_QUESTION} [[fake:cite=no-such-page]]`)).toStrictEqual({
        status: 'unknown',
      });
    });

    it('S07.1 AC5 answers unknown when the model writes text instead of give_answer', async () => {
      const model = spyOnModel();

      expect(await reply(`${RHINE_QUESTION} [[fake:no-answer]]`)).toStrictEqual({
        status: 'unknown',
      });
      expect(model).toHaveBeenCalledTimes(1);
    });

    it('S07.1 AC5 forces give_answer on the 4th call of a model that keeps searching', async () => {
      const model = spyOnModel();

      expect(await reply(`${RHINE_QUESTION} [[fake:loop]]`)).toStrictEqual({ status: 'unknown' });
      expect(model).toHaveBeenCalledTimes(4);
      const requests = model.mock.calls.map(([llmRequest]) => llmRequest);
      expect(requests.slice(0, 3).map((llmRequest) => llmRequest.toolChoice)).toEqual([
        'required',
        'required',
        'required',
      ]);
      expect(requests[3]?.toolChoice).toEqual({ name: 'give_answer' });
      expect(requests[3]?.tools.map((tool) => tool.name)).toEqual(['give_answer']);
      const toolResults = requests[3]!.messages.filter((message) => message.role === 'tool');
      expect(toolResults).toHaveLength(12);
      expect(toolResults.filter((message) => message.content.startsWith('Skipped'))).toHaveLength(
        3,
      );
    });
  });

  describe('markup', () => {
    it('S07.1 AC6 returns HTML, a Markdown link and an image in the answer unchanged', async () => {
      const body = await reply(`${RHINE_QUESTION} [[fake:markup]]`);

      expect(body.status).toBe('answered');
      if (body.status !== 'answered') return;
      expect(body.answer).toContain(
        '<b>Warning</b> <script>alert("fake")</script> <a href="javascript:alert(1)">click</a>\n',
      );
      expect(body.answer).toContain('[Open the page](https://example.test/page)\n');
      expect(body.answer).toContain('![Pictogram](https://example.test/pictogram.png)\n');
      expect(body.answer).toContain('Heat-resistant gloves');
      expect(body.sources).toStrictEqual([{ slug: rhine.slug, name: 'Hot plate stirrer Rhine' }]);
    });
  });

  describe('the question', () => {
    it.each([
      ['an empty question', { question: '' }],
      ['only spaces', { question: '    ' }],
      ['501 characters after trimming', { question: `  ${'a'.repeat(QUESTION_MAX + 1)}  ` }],
      ['a missing question', {}],
      ['a number', { question: 42 }],
      ['null', { question: null }],
    ])('S07.1 AC7 refuses %s with 400 VALIDATION_FAILED on question', async (_case, body) => {
      const model = spyOnModel();

      expectValidationFailedOnQuestion(await ask(body));
      expect(model).not.toHaveBeenCalled();
    });

    it('S07.1 AC7 accepts 500 characters with spaces around them', async () => {
      const question = `  ${'Rhine '.repeat(83)}ab  `;
      expect(question.trim()).toHaveLength(QUESTION_MAX);
      const model = spyOnModel();

      const response = await ask({ question });

      expect(response.status).toBe(200);
      AssistantReply.parse(response.body);
      const userMessage = model.mock.calls[0]?.[0].messages.find(
        (message) => message.role === 'user',
      );
      expect(userMessage?.content).toBe(question.trim());
    });
  });

  describe('who may ask', () => {
    it('S07.1 AC10 gives the same body to an anonymous visitor, a pending, a rejected, an approved contributor and an admin', async () => {
      const pending = await createSignedInUser(app, { email: 'pending@lab.test' });
      const rejected = await createSignedInUser(app, {
        email: 'rejected@lab.test',
        status: 'REJECTED',
      });

      const bodies = [];
      for (const cookie of [
        undefined,
        pending.cookie,
        rejected.cookie,
        author.cookie,
        admin.cookie,
      ]) {
        const response = await ask({ question: RHINE_QUESTION }, cookie);
        expect(response.status).toBe(200);
        bodies.push(response.text);
      }

      expect(new Set(bodies).size).toBe(1);
      expect(AssistantReply.parse(JSON.parse(bodies[0]!))).toMatchObject({ status: 'answered' });
    });

    it('S07.1 AC10 refuses a POST from another origin with 403 FORBIDDEN', async () => {
      const model = spyOnModel();

      const response = await http()
        .post('/api/assistant/ask')
        .set('Origin', 'https://evil.example')
        .set('Content-Type', 'application/json')
        .send(JSON.stringify({ question: RHINE_QUESTION }));

      expect(response.status).toBe(403);
      expect(ErrorResponse.parse(response.body).code).toBe('FORBIDDEN');
      expect(model).not.toHaveBeenCalled();
    });

    it('S07.1 AC10 refuses a body that is not JSON with 403 FORBIDDEN', async () => {
      const model = spyOnModel();

      const response = await http()
        .post('/api/assistant/ask')
        .set('Content-Type', 'text/plain')
        .send(JSON.stringify({ question: RHINE_QUESTION }));

      expect(response.status).toBe(403);
      expect(ErrorResponse.parse(response.body).code).toBe('FORBIDDEN');
      expect(model).not.toHaveBeenCalled();
    });
  });

  describe('nothing kept', () => {
    /** Rows of any `public` table whose text (every column, JSON included) contains `needle`. */
    async function tablesContaining(needle: string): Promise<string[]> {
      const client = new Client({ connectionString: TEST_DATABASE_URL });
      await client.connect();
      try {
        const { rows } = await client.query<{ tablename: string }>(
          `SELECT tablename FROM pg_tables WHERE schemaname = 'public'`,
        );
        expect(rows.length).toBeGreaterThan(0);
        const found: string[] = [];
        for (const { tablename } of rows) {
          const table = `public."${tablename.replaceAll('"', '""')}"`;
          const result = await client.query<{ count: string }>(
            `SELECT count(*) AS count FROM ${table} AS t WHERE strpos(t::text, $1) > 0`,
            [needle],
          );
          if (Number(result.rows[0]?.count) > 0) found.push(tablename);
        }
        return found;
      } finally {
        await client.end();
      }
    }

    it('S07.1 AC11 stores neither the question nor the answer, sets no cookie and logs neither', async () => {
      const token = 'zqxjvkw7731token';
      const question = `${RHINE_QUESTION} ${token}`;
      const written: string[] = [];
      const capture = (chunk: unknown) => {
        written.push(String(chunk));
        return true;
      };
      vi.spyOn(process.stdout, 'write').mockImplementation(capture);
      vi.spyOn(process.stderr, 'write').mockImplementation(capture);

      const anonymous = await ask({ question });
      const signedIn = await ask({ question }, author.cookie);
      vi.restoreAllMocks();

      for (const response of [anonymous, signedIn]) {
        expect(response.status).toBe(200);
        expect(response.headers['set-cookie']).toBeUndefined();
      }
      const body = AssistantReply.parse(anonymous.body);
      expect(body.status).toBe('answered');
      if (body.status !== 'answered') return;
      expect(body.answer).toContain('\n');

      expect(await tablesContaining(token)).toEqual([]);
      expect(await tablesContaining(body.answer)).toEqual([]);
      // The scan does find what is stored.
      expect(await tablesContaining(rhine.slug)).toContain('instruments');

      const logs = written.join('');
      expect(logs).not.toContain(token);
      expect(logs).not.toContain(body.answer);
    });
  });
});
