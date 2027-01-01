import { ErrorResponse } from '@labsafe/shared';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { LLM_PROVIDER } from '../src/modules/assistant/llm/llm-provider';
import { OpenAiCompatibleProvider } from '../src/modules/assistant/llm/openai-compatible.provider';
import { createTestApp, resetTables } from './helpers';

// The real provider in the real app, with a stubbed `fetch` that is restored: no network (AC3).

const KEY = 'gsk_int-test-key-never-shown-0123456789';

describe('POST /api/assistant/ask with AI_PROVIDER=openai-compatible (S07.4)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp({
      COOKIE_SECURE: 'false',
      AI_PROVIDER: 'openai-compatible',
      AI_API_KEY: KEY,
      AI_BASE_URL: 'https://llm.example.test/v1',
    });
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetTables();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function ask() {
    return request(app.getHttpServer())
      .post('/api/assistant/ask')
      .set('Content-Type', 'application/json')
      .send({ question: 'Which gloves do I need for the Hot plate stirrer Rhine?' });
  }

  it('S07.4 AC1 uses the OpenAI-compatible provider when AI_PROVIDER is openai-compatible', () => {
    expect(app.get(LLM_PROVIDER)).toBeInstanceOf(OpenAiCompatibleProvider);
  });

  it.each([429, 500])(
    'S07.4 AC2 answers a %d from the model with 429 ASSISTANT_BUSY and no key',
    async (status) => {
      const fetchMock = vi.fn(async () => new Response(`{"error":"${KEY}"}`, { status }));
      vi.stubGlobal('fetch', fetchMock);

      const response = await ask();

      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(response.status).toBe(429);
      expect(ErrorResponse.parse(response.body).code).toBe('ASSISTANT_BUSY');
      expect(JSON.stringify(response.body)).not.toContain(KEY);
    },
  );

  it('S07.4 AC2 answers a body it cannot read with 429 ASSISTANT_BUSY', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{"choices":[]}', { status: 200 })),
    );

    const response = await ask();

    expect(response.status).toBe(429);
    expect(ErrorResponse.parse(response.body).code).toBe('ASSISTANT_BUSY');
  });
});
