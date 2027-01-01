import { AssistantReply, ErrorResponse, QUESTION_MAX } from '@labsafe/shared';
import { type INestApplication, Logger } from '@nestjs/common';
import request from 'supertest';
import { DataSource, QueryFailedError } from 'typeorm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { hourBucket } from '../src/modules/assistant/hour-bucket';
import { LLM_PROVIDER, type LlmProvider } from '../src/modules/assistant/llm/llm-provider';
import { createSignedInUser } from './auth-helpers';
import { createTestApp, resetTables } from './helpers';
import { publishPage } from './page-helpers';

const LIMIT = 2;
const TIMEOUT_MS = 200;
const HOUR_MS = 60 * 60 * 1000;
const RHINE_QUESTION = 'Which gloves do I need for the Hot plate stirrer Rhine?';
const BUSY_BODY = {
  statusCode: 429,
  code: 'ASSISTANT_BUSY',
  message: 'The assistant is busy. Try again later.',
};

describe('the hourly assistant limit (S07.3)', () => {
  let app: INestApplication;
  /** The same app with a 200 ms deadline, for `[[fake:slow]]` (S07.3 BE-02). */
  let quickApp: INestApplication;
  let dataSource: DataSource;

  beforeAll(async () => {
    app = await createTestApp({ COOKIE_SECURE: 'false', AI_HOURLY_LIMIT: String(LIMIT) });
    quickApp = await createTestApp({
      COOKIE_SECURE: 'false',
      AI_HOURLY_LIMIT: String(LIMIT),
      AI_TIMEOUT_MS: String(TIMEOUT_MS),
    });
    dataSource = app.get(DataSource);
  });

  afterAll(async () => {
    await quickApp.close();
    await app.close();
  });

  beforeEach(async () => {
    await resetTables();
    await awayFromHourEnd();
    const author = await createSignedInUser(app, {
      name: 'Ada Author',
      email: 'author@lab.test',
      status: 'APPROVED',
    });
    const admin = await createSignedInUser(app, {
      name: 'Anna Approver',
      email: 'admin@lab.test',
      role: 'ADMIN',
      status: 'APPROVED',
    });
    await publishPage(app, author, admin.cookie, {
      name: 'Hot plate stirrer Rhine',
      manufacturer: null,
      model: null,
      protectiveEquipment: [{ item: 'HEAT_RESISTANT_GLOVES', note: null }],
    });
    // Longer than the default 10 s hook time-out: `awayFromHourEnd` may wait up to 10 s.
  }, 30_000);

  afterEach(() => {
    vi.restoreAllMocks();
  });

  /**
   * Waits for the next hour when less than 10 s of this one are left, so a test that counts
   * from an empty hour can't see the count reset under it (E07 design "Risks").
   */
  async function awayFromHourEnd(): Promise<void> {
    const left = hourBucket(new Date()).getTime() + HOUR_MS - Date.now();
    if (left < 10_000) await new Promise((resolve) => setTimeout(resolve, left + 50));
  }

  /** `POST /api/assistant/ask` from a client without a cookie, with its own user agent. */
  function ask(body: unknown, userAgent = 'browser-one', target = app) {
    return request(target.getHttpServer())
      .post('/api/assistant/ask')
      .set('Content-Type', 'application/json')
      .set('User-Agent', userAgent)
      .send(JSON.stringify(body));
  }

  /** Every `complete` call the model gets; the stand-in still answers. */
  function spyOnModel() {
    return vi.spyOn(app.get<LlmProvider>(LLM_PROVIDER), 'complete');
  }

  /** The questions the model was sent, each once (one question takes several calls). */
  function questionsSent(model: ReturnType<typeof spyOnModel>): string[] {
    const questions = model.mock.calls.map(([llmRequest]) => {
      const user = llmRequest.messages.find((message) => message.role === 'user');
      return user?.content ?? '';
    });
    return [...new Set(questions)];
  }

  /** Sets the count of `hour` as a test's starting point. */
  async function setCount(hour: Date, count: number): Promise<void> {
    await dataSource.query(
      `INSERT INTO assistant_usage (hour_bucket, message_count) VALUES ($1, $2)
       ON CONFLICT (hour_bucket) DO UPDATE SET message_count = EXCLUDED.message_count`,
      [hour, count],
    );
  }

  /** The count of `hour`, or null when it has no row. */
  async function countOf(hour: Date): Promise<number | null> {
    const rows = await dataSource.query<{ message_count: number }[]>(
      'SELECT message_count FROM assistant_usage WHERE hour_bucket = $1',
      [hour],
    );
    return rows[0]?.message_count ?? null;
  }

  const currentHour = () => hourBucket(new Date());

  it('S07.3 AC1 answers two questions and refuses a third from another client without calling the model', async () => {
    const model = spyOnModel();

    for (const userAgent of ['browser-one', 'browser-one']) {
      const response = await ask({ question: RHINE_QUESTION }, userAgent);
      expect(response.status).toBe(200);
      expect(AssistantReply.parse(response.body).status).toBe('answered');
    }
    const callsBefore = model.mock.calls.length;

    const third = await ask({ question: `${RHINE_QUESTION} again` }, 'browser-two');

    expect(third.status).toBe(429);
    expect(third.body).toStrictEqual(BUSY_BODY);
    expect(ErrorResponse.parse(third.body).code).toBe('ASSISTANT_BUSY');
    expect(model.mock.calls.length).toBe(callsBefore);
    expect(await countOf(currentHour())).toBe(LIMIT);
  });

  it('S07.3 AC2 answers in a new hour although the previous hour reached the limit', async () => {
    const hour = currentHour();
    const previous = new Date(hour.getTime() - HOUR_MS);
    await setCount(previous, LIMIT);

    const response = await ask({ question: RHINE_QUESTION });

    expect(response.status).toBe(200);
    expect(AssistantReply.parse(response.body).status).toBe('answered');
    expect(await countOf(hour)).toBe(1);
    expect(await countOf(previous)).toBe(LIMIT);
  });

  it('S07.3 AC4 leaves the count unchanged for an empty, blank or over-long question', async () => {
    const hour = currentHour();
    await setCount(hour, 1);
    const model = spyOnModel();

    for (const question of ['', '   ', 'x'.repeat(QUESTION_MAX + 1)]) {
      expect((await ask({ question })).status).toBe(400);
    }

    expect(await countOf(hour)).toBe(1);
    expect(model).not.toHaveBeenCalled();
  });

  it('S07.3 AC4 leaves the count unchanged for a question refused by the limit', async () => {
    const hour = currentHour();
    await setCount(hour, LIMIT);

    expect((await ask({ question: RHINE_QUESTION })).status).toBe(429);

    expect(await countOf(hour)).toBe(LIMIT);
  });

  it('S07.3 AC4 counts a question sent to the model whose reply is unknown', async () => {
    const hour = currentHour();
    await setCount(hour, 1);

    const response = await ask({ question: 'How do I calibrate the quaggaphone?' });

    expect(response.status).toBe(200);
    expect(response.body).toStrictEqual({ status: 'unknown' });
    expect(await countOf(hour)).toBe(2);
  });

  it('S07.3 AC4 counts a question sent to the model when the provider fails', async () => {
    const hour = currentHour();
    await setCount(hour, 1);
    spyOnModel().mockRejectedValue(new Error('provider down'));

    const response = await ask({ question: RHINE_QUESTION });

    expect(response.status).not.toBe(200);
    expect(await countOf(hour)).toBe(2);
  });

  it('S07.3 AC4 starts the hour at 1 with its first question', async () => {
    await ask({ question: RHINE_QUESTION });

    expect(await countOf(currentHour())).toBe(1);
  });

  it('S07.3 AC5 lets exactly one of two simultaneous last questions reach the model', async () => {
    const hour = currentHour();
    await setCount(hour, LIMIT - 1);
    const model = spyOnModel();
    const questions = [`${RHINE_QUESTION} first`, `${RHINE_QUESTION} second`];

    const responses = await Promise.all(
      questions.map((question, index) => ask({ question }, `browser-${index}`)),
    );

    expect(responses.map((response) => response.status).sort()).toEqual([200, 429]);
    const refused = responses.find((response) => response.status === 429);
    expect(refused?.body).toStrictEqual(BUSY_BODY);
    expect(questionsSent(model)).toHaveLength(1);
    expect(await countOf(hour)).toBe(LIMIT);
  });

  it('S07.3 AC5 counts two simultaneous first questions of an hour as two', async () => {
    const hour = currentHour();

    const responses = await Promise.all([
      ask({ question: RHINE_QUESTION }, 'browser-one'),
      ask({ question: RHINE_QUESTION }, 'browser-two'),
    ]);

    expect(responses.map((response) => response.status)).toEqual([200, 200]);
    expect(await countOf(hour)).toBe(2);
  });

  it('S07.3 AC8 assistant_usage holds only the hour and its count', async () => {
    const columns = await dataSource.query<{ column_name: string; data_type: string }[]>(
      `SELECT column_name, data_type FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'assistant_usage' ORDER BY column_name`,
    );

    expect(columns).toEqual([
      { column_name: 'created_at', data_type: 'timestamp with time zone' },
      { column_name: 'hour_bucket', data_type: 'timestamp with time zone' },
      { column_name: 'message_count', data_type: 'integer' },
      { column_name: 'updated_at', data_type: 'timestamp with time zone' },
    ]);
  });

  it('S07.3 AC8 stores one row with the hour start and its count, and no question text', async () => {
    const token = 'zebracorn7731';

    await ask({ question: `${RHINE_QUESTION} ${token}` });

    const rows = await dataSource.query<Record<string, unknown>[]>(
      'SELECT hour_bucket, message_count FROM assistant_usage',
    );
    expect(rows).toEqual([{ hour_bucket: currentHour(), message_count: 1 }]);
    const text = await dataSource.query<{ text: string }[]>(
      "SELECT string_agg(assistant_usage::text, ' ') AS text FROM assistant_usage",
    );
    expect(text[0]?.text).not.toContain(token);
  });

  it('S07.3 AC8 refuses a count below 1', async () => {
    const error: unknown = await setCount(currentHour(), 0).then(
      () => undefined,
      (caught: unknown) => caught,
    );

    expect(error).toBeInstanceOf(QueryFailedError);
    const driverError = (error as QueryFailedError<Error & { code?: string; constraint?: string }>)
      .driverError;
    expect(driverError.code).toBe('23514');
    expect(driverError.constraint).toBe('assistant_usage_message_count_check');
  });

  it.each(['provider-error', 'rate-limit', 'slow'])(
    'S07.3 AC6 answers [[fake:%s]] with 429 ASSISTANT_BUSY and counts the question',
    async (trigger) => {
      const hour = currentHour();
      await setCount(hour, 1);
      const warn = vi.spyOn(Logger.prototype, 'warn');
      const started = Date.now();

      const response = await ask(
        { question: `${RHINE_QUESTION} [[fake:${trigger}]]` },
        'browser-one',
        quickApp,
      );

      expect(response.status).toBe(429);
      expect(response.body).toStrictEqual(BUSY_BODY);
      expect(Date.now() - started).toBeLessThan(TIMEOUT_MS + 2_000);
      expect(await countOf(hour)).toBe(2);
      const lines = warn.mock.calls.map(([line]) => String(line));
      expect(lines.filter((line) => line.includes('unavailable'))).toHaveLength(1);
      expect(lines.join('\n')).not.toContain(RHINE_QUESTION);
    },
  );

  it('S07.3 AC6 answers in time with the 200 ms deadline when the model is well', async () => {
    const response = await ask({ question: RHINE_QUESTION }, 'browser-one', quickApp);

    expect(response.status).toBe(200);
    expect(AssistantReply.parse(response.body).status).toBe('answered');
  });

  it('S07.3 AC6 keeps an error that is not a provider failure a 500 INTERNAL_ERROR', async () => {
    const hour = currentHour();
    await setCount(hour, 1);
    spyOnModel().mockRejectedValue(new Error('not a provider failure'));

    const response = await ask({ question: RHINE_QUESTION });

    expect(response.status).toBe(500);
    expect(ErrorResponse.parse(response.body).code).toBe('INTERNAL_ERROR');
    expect(JSON.stringify(response.body)).not.toContain('not a provider failure');
    expect(await countOf(hour)).toBe(2);
  });
});
