import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ALL_TOOLS, TOOL_NAMES } from '../../../../src/modules/assistant/assistant-prompt';
import {
  type LlmRequest,
  LlmUnavailableError,
} from '../../../../src/modules/assistant/llm/llm-provider';
import {
  OpenAiCompatibleProvider,
  PROVIDER_ERROR_LOG_MAX,
} from '../../../../src/modules/assistant/llm/openai-compatible.provider';

// Every test stubs the global `fetch` and restores it: none reaches the network (S07.4 AC3).

const KEY = 'gsk_test-key-never-shown-0123456789';
const SETTINGS = {
  baseUrl: 'https://llm.example.test/openai/v1',
  apiKey: KEY,
  model: 'openai/gpt-oss-120b',
};

const REQUEST: LlmRequest = {
  messages: [
    { role: 'system', content: 'You are the librarian.' },
    { role: 'user', content: 'Which gloves do I need?' },
    {
      role: 'assistant',
      content: null,
      toolCalls: [{ id: 'call-1', name: TOOL_NAMES.search, arguments: '{"query":"gloves"}' }],
    },
    { role: 'tool', toolCallId: 'call-1', content: '[]' },
  ],
  tools: ALL_TOOLS,
  toolChoice: 'required',
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function stubFetch(implementation: (input: string, init: RequestInit) => Promise<Response>) {
  const fetchMock = vi.fn(implementation);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

async function failureOf(work: Promise<unknown>): Promise<LlmUnavailableError> {
  try {
    await work;
  } catch (error) {
    expect(error).toBeInstanceOf(LlmUnavailableError);
    return error as LlmUnavailableError;
  }
  throw new Error('complete did not throw');
}

/** Neither the key nor the provider's own text is in the error or anything it wraps. */
function expectNoSecret(error: LlmUnavailableError, providerText = 'provider-secret-text') {
  const seen = [error.message, String(error.stack), String(error.cause ?? '')].join('\n');
  expect(seen).not.toContain(KEY);
  expect(seen).not.toContain(providerText);
}

describe('OpenAiCompatibleProvider', () => {
  let provider: OpenAiCompatibleProvider;
  let signal: AbortSignal;

  beforeEach(() => {
    provider = new OpenAiCompatibleProvider(SETTINGS);
    signal = new AbortController().signal;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('S07.4 AC2 posts one chat/completions request with the key, the tools and the settings', async () => {
    const fetchMock = stubFetch(async () =>
      jsonResponse({ choices: [{ message: { content: 'hello', tool_calls: [] } }] }),
    );

    await provider.complete(REQUEST, signal);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('https://llm.example.test/openai/v1/chat/completions');
    expect(init?.method).toBe('POST');
    expect(init?.signal).toBe(signal);
    const headers = new Headers(init?.headers);
    expect(headers.get('Authorization')).toBe(`Bearer ${KEY}`);
    expect(headers.get('Content-Type')).toBe('application/json');
    expect(JSON.parse(String(init?.body))).toEqual({
      model: 'openai/gpt-oss-120b',
      messages: [
        { role: 'system', content: 'You are the librarian.' },
        { role: 'user', content: 'Which gloves do I need?' },
        {
          role: 'assistant',
          content: null,
          tool_calls: [
            {
              id: 'call-1',
              type: 'function',
              function: { name: TOOL_NAMES.search, arguments: '{"query":"gloves"}' },
            },
          ],
        },
        { role: 'tool', tool_call_id: 'call-1', content: '[]' },
      ],
      tools: ALL_TOOLS.map((tool) => ({
        type: 'function',
        function: {
          name: tool.name,
          description: tool.description,
          parameters: tool.parameters,
        },
      })),
      tool_choice: 'required',
      reasoning_effort: 'low',
      max_completion_tokens: 1024,
      temperature: 0,
    });
  });

  it('S07.4 AC2 forces one named tool and joins a base URL that ends in a slash', async () => {
    const fetchMock = stubFetch(async () =>
      jsonResponse({ choices: [{ message: { content: null } }] }),
    );
    const slashed = new OpenAiCompatibleProvider({
      ...SETTINGS,
      baseUrl: 'http://ollama:11434/v1/',
    });

    await slashed.complete(
      { ...REQUEST, toolChoice: { name: TOOL_NAMES.answer }, messages: [] },
      signal,
    );

    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('http://ollama:11434/v1/chat/completions');
    expect(JSON.parse(String(init?.body)).tool_choice).toEqual({
      type: 'function',
      function: { name: TOOL_NAMES.answer },
    });
  });

  it('S07.4 AC2 sends an assistant message without tool calls with no tool_calls field', async () => {
    const fetchMock = stubFetch(async () =>
      jsonResponse({ choices: [{ message: { content: 'ok' } }] }),
    );

    await provider.complete(
      { ...REQUEST, messages: [{ role: 'assistant', content: 'text', toolCalls: [] }] },
      signal,
    );

    const [, init] = fetchMock.mock.calls[0] ?? [];
    expect(JSON.parse(String(init?.body)).messages).toEqual([
      { role: 'assistant', content: 'text' },
    ]);
  });

  it('S07.4 AC2 reads back the tool calls and the text, ignoring unknown fields', async () => {
    stubFetch(async () =>
      jsonResponse({
        id: 'chatcmpl-1',
        usage: { total_tokens: 12 },
        choices: [
          {
            index: 0,
            finish_reason: 'tool_calls',
            message: {
              role: 'assistant',
              content: 'Let me look.',
              reasoning: 'thinking…',
              tool_calls: [
                {
                  id: 'call-9',
                  type: 'function',
                  function: { name: TOOL_NAMES.read, arguments: '{"slug":"hot-plate"}' },
                },
              ],
            },
          },
        ],
      }),
    );

    const reply = await provider.complete(REQUEST, signal);

    expect(reply).toEqual({
      content: 'Let me look.',
      toolCalls: [{ id: 'call-9', name: TOOL_NAMES.read, arguments: '{"slug":"hot-plate"}' }],
    });
  });

  it('S07.4 AC2 reads a reply with no content and no tool calls as empty', async () => {
    stubFetch(async () => jsonResponse({ choices: [{ message: { role: 'assistant' } }] }));

    expect(await provider.complete(REQUEST, signal)).toEqual({ content: null, toolCalls: [] });
  });

  it('S07.4 AC2 turns a 429 into a rate-limit failure', async () => {
    stubFetch(async () => jsonResponse({ error: { message: 'provider-secret-text' } }, 429));

    const error = await failureOf(provider.complete(REQUEST, signal));

    expect(error.kind).toBe('rate-limit');
    expectNoSecret(error);
  });

  it.each([400, 401, 404, 500, 503])(
    'S07.4 AC2 turns a %d into a provider failure',
    async (status) => {
      stubFetch(async () => jsonResponse({ error: { message: 'provider-secret-text' } }, status));

      const error = await failureOf(provider.complete(REQUEST, signal));

      expect(error.kind).toBe('error');
      expectNoSecret(error);
    },
  );

  it('S07.4 AC2 turns a network error into a provider failure', async () => {
    stubFetch(async () => {
      throw new TypeError('fetch failed');
    });

    const error = await failureOf(provider.complete(REQUEST, signal));

    expect(error.kind).toBe('error');
    expectNoSecret(error);
  });

  it('S07.4 AC2 turns the deadline abort into a time-out', async () => {
    const controller = new AbortController();
    stubFetch(
      (_url, init) =>
        new Promise((_, reject) => {
          init.signal?.addEventListener('abort', () => reject(init.signal?.reason), {
            once: true,
          });
        }),
    );

    const work = provider.complete(REQUEST, controller.signal);
    controller.abort(new DOMException('The operation timed out.', 'TimeoutError'));
    const error = await failureOf(work);

    expect(error.kind).toBe('timeout');
  });

  it('S07.4 AC2 turns an abort while the body is read into a time-out', async () => {
    const controller = new AbortController();
    stubFetch(async () => {
      controller.abort();
      return new Response('{"choices": [', { status: 200 });
    });

    const error = await failureOf(provider.complete(REQUEST, controller.signal));

    expect(error.kind).toBe('timeout');
  });

  it.each([
    ['text that is not JSON', 'provider-secret-text'],
    ['no choices', JSON.stringify({ object: 'provider-secret-text' })],
    ['an empty choices list', JSON.stringify({ choices: [] })],
    ['a choice without a message', JSON.stringify({ choices: [{ index: 0 }] })],
    [
      'tool arguments that are not text',
      JSON.stringify({
        choices: [
          {
            message: {
              tool_calls: [
                { id: 'call-1', function: { name: TOOL_NAMES.search, arguments: { query: 1 } } },
              ],
            },
          },
        ],
      }),
    ],
    [
      'content that is not text',
      JSON.stringify({ choices: [{ message: { content: { text: 'provider-secret-text' } } }] }),
    ],
  ])('S07.4 AC2 turns a body with %s into a bad response', async (_case, body) => {
    stubFetch(async () => new Response(body, { status: 200 }));

    const error = await failureOf(provider.complete(REQUEST, signal));

    expect(error.kind).toBe('bad-response');
    expectNoSecret(error);
  });

  describe('a non-2xx answer (B1)', () => {
    afterEach(() => {
      vi.restoreAllMocks();
    });

    function spyWarn() {
      return vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    }

    /** Groq's answer when the model wrote text where a tool call was required. */
    const toolUseFailed = (code: string) => ({
      error: {
        message: 'Tool choice is required, but model did not call a tool',
        type: 'invalid_request_error',
        code,
        failed_generation: 'Heat-resistant gloves are required. provider-secret-text',
      },
    });

    it('S07.4 AC2 logs the status and the provider error type, code and message on one line', async () => {
      const warn = spyWarn();
      stubFetch(async () => jsonResponse(toolUseFailed('tool_use_failed'), 400));

      await failureOf(provider.complete(REQUEST, signal));

      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn.mock.calls[0]?.[0]).toBe(
        'The model answered HTTP 400. Provider error: type=invalid_request_error, ' +
          'code=tool_use_failed, message=Tool choice is required, but model did not call a tool',
      );
    });

    it('S07.4 AC2 never logs the key, the request, the question or the failed generation', async () => {
      const warn = spyWarn();
      const fetchMock = stubFetch(async () =>
        jsonResponse(
          {
            error: {
              message: `Invalid key ${KEY}\nfor Which gloves`,
              type: 'invalid_request_error',
              code: 'invalid_api_key',
              failed_generation: 'provider-secret-text',
            },
          },
          401,
        ),
      );

      await failureOf(provider.complete(REQUEST, signal));

      const line = String(warn.mock.calls[0]?.[0]);
      expect(line).not.toContain(KEY);
      expect(line).toContain('[key]');
      expect(line).not.toContain('\n');
      expect(line).not.toContain('provider-secret-text');
      expect(line).not.toContain('You are the librarian.');
      expect(line).not.toContain('Which gloves do I need?');
      expect(line).not.toContain(String(fetchMock.mock.calls[0]?.[1].body));
    });

    it('S07.4 AC2 cuts the provider error text short', async () => {
      const warn = spyWarn();
      stubFetch(async () =>
        jsonResponse({ error: { type: 'server_error', message: 'x'.repeat(5000) } }, 500),
      );

      await failureOf(provider.complete(REQUEST, signal));

      const line = String(warn.mock.calls[0]?.[0]);
      const detail = line.slice(line.indexOf('Provider error: ') + 'Provider error: '.length);
      expect(detail).toHaveLength(PROVIDER_ERROR_LOG_MAX);
    });

    it.each([
      ['text that is not JSON', 'provider-secret-text'],
      ['JSON without an error object', JSON.stringify({ detail: 'provider-secret-text' })],
    ])('S07.4 AC2 logs only the status for a body with %s', async (_case, body) => {
      const warn = spyWarn();
      stubFetch(async () => new Response(body, { status: 502 }));

      const error = await failureOf(provider.complete(REQUEST, signal));

      expect(error.kind).toBe('error');
      expect(warn.mock.calls[0]?.[0]).toBe('The model answered HTTP 502.');
    });

    it.each(['tool_use_failed', 'output_parse_failed'])(
      'S07.4 AC2 turns a 400 %s into a no-tool-call failure',
      async (code) => {
        spyWarn();
        stubFetch(async () => jsonResponse(toolUseFailed(code), 400));

        const error = await failureOf(provider.complete(REQUEST, signal));

        expect(error.kind).toBe('no-tool-call');
        expectNoSecret(error);
      },
    );

    it.each([
      [400, 'invalid_request_error'],
      [500, 'tool_use_failed'],
    ])('S07.4 AC2 keeps a %d with code %s a provider failure', async (status, code) => {
      spyWarn();
      stubFetch(async () => jsonResponse(toolUseFailed(code), status));

      expect((await failureOf(provider.complete(REQUEST, signal))).kind).toBe('error');
    });
  });

  it('S07.4 AC3 restores the real fetch after each test', () => {
    expect(vi.isMockFunction(globalThis.fetch)).toBe(false);
  });
});
