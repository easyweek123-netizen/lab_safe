import { ANSWER_MAX } from '@labsafe/shared';
import { Logger } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppException } from '../../../../src/common/app.exception';
import { TOOL_NAMES } from '../../../../src/modules/assistant/assistant-prompt';
import {
  AssistantService,
  SKIPPED_TOOL_RESULT,
} from '../../../../src/modules/assistant/assistant.service';
import { FakeLlmProvider } from '../../../../src/modules/assistant/llm/fake-llm.provider';
import {
  type LlmMessage,
  type LlmProvider,
  type LlmRequest,
  type LlmResponse,
  LlmUnavailableError,
} from '../../../../src/modules/assistant/llm/llm-provider';
import {
  DANUBE,
  RHINE,
  RHINE_TEXT,
  call,
  scriptedProvider,
  stubConfig,
  stubTools,
  stubUsage,
  toolReply,
} from './assistant-stubs';

const QUESTION = 'Which gloves do I need for the Hot plate stirrer Rhine?';

const search = (id: string, query = 'gloves Rhine') => call(id, TOOL_NAMES.search, { query });
const read = (id: string, slug = RHINE.slug) => call(id, TOOL_NAMES.read, { slug });
const answer = (id: string, args: unknown) => call(id, TOOL_NAMES.answer, args);
const answered = (text: string, sources: string[]) => ({
  status: 'answered',
  answer: text,
  sources,
});

function setup(...replies: Parameters<typeof scriptedProvider>[0]) {
  const scripted = scriptedProvider(replies);
  const stubs = stubTools();
  const usage = stubUsage();
  const service = new AssistantService(scripted.provider, stubs.tools, usage.usage, stubConfig());
  return { service, ...scripted, ...stubs, reserve: usage.reserve };
}

function toolNames(request: LlmRequest): string[] {
  return request.tools.map((tool) => tool.name);
}

function toolMessages(messages: LlmMessage[]) {
  return messages.filter((message) => message.role === 'tool');
}

describe('AssistantService.ask and the hourly count', () => {
  it('S07.3 AC1 refuses with 429 ASSISTANT_BUSY and never calls the model when the hour is full', async () => {
    const scripted = scriptedProvider([toolReply(search('c1'))]);
    const stubs = stubTools();
    const { usage } = stubUsage(0);
    const service = new AssistantService(scripted.provider, stubs.tools, usage, stubConfig());

    const error: unknown = await service.ask(QUESTION).then(
      () => undefined,
      (caught: unknown) => caught,
    );

    expect(error).toBeInstanceOf(AppException);
    expect(error).toMatchObject({
      status: 429,
      code: 'ASSISTANT_BUSY',
      message: 'The assistant is busy. Try again later.',
    });
    expect(scripted.provider.complete).not.toHaveBeenCalled();
    expect(stubs.searchSafetyPages).not.toHaveBeenCalled();
  });

  it('S07.3 AC4 reserves once, with the current time, before the first model call', async () => {
    const { service, reserve, provider } = setup(
      toolReply(answer('c1', { status: 'unknown', answer: '', sources: [] })),
    );
    const before = Date.now();

    await service.ask(QUESTION);

    expect(reserve).toHaveBeenCalledTimes(1);
    const now = reserve.mock.calls[0]?.[0];
    expect(now).toBeInstanceOf(Date);
    expect(now?.getTime()).toBeGreaterThanOrEqual(before);
    expect(now?.getTime()).toBeLessThanOrEqual(Date.now());
    expect(reserve.mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(provider.complete).mock.invocationCallOrder[0] ?? 0,
    );
  });
});

describe('AssistantService.ask', () => {
  it('S07.1 AC2 searches, reads and answers with the page it read', async () => {
    const { service, requests, getSafetyPage, searchSafetyPages } = setup(
      toolReply(search('c1')),
      toolReply(read('c2')),
      toolReply(answer('c3', answered('Wear heat-resistant gloves.', [RHINE.slug]))),
    );

    const reply = await service.ask(QUESTION);

    expect(reply).toEqual({
      status: 'answered',
      answer: 'Wear heat-resistant gloves.',
      sources: [RHINE],
    });
    expect(searchSafetyPages).toHaveBeenCalledWith({ query: 'gloves Rhine' });
    expect(getSafetyPage).toHaveBeenCalledWith({ slug: RHINE.slug });
    expect(requests).toHaveLength(3);
    for (const request of requests) {
      expect(toolNames(request)).toEqual([TOOL_NAMES.search, TOOL_NAMES.read, TOOL_NAMES.answer]);
      expect(request.toolChoice).toBe('required');
    }
  });

  it('S07.1 AC2 sends the system prompt and the question, then each tool result once', async () => {
    const { service, requests } = setup(
      toolReply(search('c1')),
      toolReply(read('c2')),
      toolReply(answer('c3', answered('Gloves.', [RHINE.slug]))),
    );

    await service.ask(QUESTION);

    const [first, , last] = requests;
    expect(first?.messages).toHaveLength(2);
    expect(first?.messages[0]?.role).toBe('system');
    expect(first?.messages[1]).toEqual({ role: 'user', content: QUESTION });
    const tools = toolMessages(last?.messages ?? []);
    expect(tools).toEqual([
      { role: 'tool', toolCallId: 'c1', content: JSON.stringify([RHINE]) },
      { role: 'tool', toolCallId: 'c2', content: RHINE_TEXT },
    ]);
    expect(last?.messages.filter((message) => message.role === 'assistant')).toHaveLength(2);
  });

  it('S07.1 AC2 passes an abort signal to every provider call', async () => {
    const { service, signals } = setup(
      toolReply(answer('c1', { status: 'unknown', answer: '', sources: [] })),
    );

    await service.ask(QUESTION);

    expect(signals).toHaveLength(1);
    expect(signals[0]).toBeInstanceOf(AbortSignal);
  });

  it('S07.1 AC2 takes the name of a source from the read, not from the search', async () => {
    const { service, getSafetyPage } = setup(
      toolReply(read('c1')),
      toolReply(answer('c2', answered('Gloves.', [RHINE.slug]))),
    );
    getSafetyPage.mockResolvedValueOnce({
      text: RHINE_TEXT,
      source: { slug: RHINE.slug, name: 'Hot plate stirrer Rhine (renamed)' },
    });

    const reply = await service.ask(QUESTION);

    expect(reply).toEqual({
      status: 'answered',
      answer: 'Gloves.',
      sources: [{ slug: RHINE.slug, name: 'Hot plate stirrer Rhine (renamed)' }],
    });
  });

  it('S07.1 AC3 answers unknown when the model says it does not know', async () => {
    const { service } = setup(
      toolReply(search('c1', 'zebra')),
      toolReply(answer('c2', { status: 'unknown', answer: '', sources: [] })),
    );

    expect(await service.ask('Does the zebra bite?')).toEqual({ status: 'unknown' });
  });

  it('S07.1 AC3 answers unknown when the model answers but read nothing', async () => {
    const { service } = setup(
      toolReply(search('c1', 'zebra')),
      toolReply(answer('c2', answered('Zebras bite.', []))),
    );

    expect(await service.ask('Does the zebra bite?')).toEqual({ status: 'unknown' });
  });

  it('S07.1 AC5 drops a cited slug that was only found by the search, not read', async () => {
    const { service } = setup(
      toolReply(search('c1', 'lab')),
      toolReply(read('c2', RHINE.slug)),
      toolReply(answer('c3', answered('Gloves.', [DANUBE.slug, RHINE.slug]))),
    );

    expect(await service.ask(QUESTION)).toEqual({
      status: 'answered',
      answer: 'Gloves.',
      sources: [RHINE],
    });
  });

  it('S07.1 AC5 answers unknown when every cited slug is unread, unpublished or unknown', async () => {
    const { service } = setup(
      toolReply(read('c1', 'pending-page')),
      toolReply(answer('c2', answered('Gloves.', ['pending-page', DANUBE.slug, 'no-such-page']))),
    );

    expect(await service.ask(QUESTION)).toEqual({ status: 'unknown' });
  });

  it('S07.1 AC5 lists a source read and cited twice once, in the order of the model', async () => {
    const { service } = setup(
      toolReply(read('c1', RHINE.slug), read('c2', DANUBE.slug)),
      toolReply(answer('c3', answered('Both.', [DANUBE.slug, RHINE.slug, DANUBE.slug]))),
    );

    expect(await service.ask(QUESTION)).toEqual({
      status: 'answered',
      answer: 'Both.',
      sources: [DANUBE, RHINE],
    });
  });

  it('S07.1 AC5 keeps the read set per question, never between questions', async () => {
    const { service } = setup(
      toolReply(read('c1')),
      toolReply(answer('c2', answered('Gloves.', [RHINE.slug]))),
      toolReply(answer('c3', answered('Gloves.', [RHINE.slug]))),
    );

    expect((await service.ask(QUESTION)).status).toBe('answered');
    expect(await service.ask(QUESTION)).toEqual({ status: 'unknown' });
  });

  it('S07.1 AC5 answers unknown for an empty or only-spaces answer', async () => {
    for (const text of ['', '  \n ']) {
      const { service } = setup(
        toolReply(read('c1')),
        toolReply(answer('c2', answered(text, [RHINE.slug]))),
      );
      expect(await service.ask(QUESTION)).toEqual({ status: 'unknown' });
    }
  });

  it('S07.1 AC5 answers unknown for give_answer arguments that are not valid', async () => {
    const invalid: unknown[] = [
      '{"status": "answered", "answer": "Gloves.", "sources": ["hot-plate',
      'not json',
      { answer: 'Gloves.', sources: [RHINE.slug] },
      { status: 'maybe', answer: 'Gloves.', sources: [RHINE.slug] },
      { status: 'answered', answer: 'Gloves.', sources: RHINE.slug },
      { status: 'answered', answer: 42, sources: [RHINE.slug] },
      [],
    ];
    for (const args of invalid) {
      const { service } = setup(toolReply(read('c1')), toolReply(answer('c2', args)));
      expect(await service.ask(QUESTION)).toEqual({ status: 'unknown' });
    }
  });

  it('S07.1 AC5 answers unknown when the model writes text instead of calling a tool', async () => {
    const { service, requests } = setup({ content: 'Wear gloves.', toolCalls: [] });

    expect(await service.ask(QUESTION)).toEqual({ status: 'unknown' });
    expect(requests).toHaveLength(1);
  });

  it('S07.1 AC5 offers only give_answer, forced, on a 4th call after 3 rounds of tools', async () => {
    const { service, requests } = setup(
      toolReply(search('c1')),
      toolReply(search('c2')),
      toolReply(read('c3')),
      toolReply(answer('c4', answered('Gloves.', [RHINE.slug]))),
    );

    expect(await service.ask(QUESTION)).toEqual({
      status: 'answered',
      answer: 'Gloves.',
      sources: [RHINE],
    });
    expect(requests).toHaveLength(4);
    expect(requests.slice(0, 3).map((request) => request.toolChoice)).toEqual([
      'required',
      'required',
      'required',
    ]);
    expect(toolNames(requests[3]!)).toEqual([TOOL_NAMES.answer]);
    expect(requests[3]?.toolChoice).toEqual({ name: TOOL_NAMES.answer });
    expect(toolMessages(requests[3]!.messages)).toHaveLength(3);
  });

  it('S07.1 AC5 answers unknown when the model keeps calling tools on the forced call', async () => {
    const { service, requests, searchSafetyPages } = setup(
      toolReply(search('c1')),
      toolReply(search('c2')),
      toolReply(search('c3')),
      toolReply(search('c4')),
      toolReply(answer('c5', answered('Gloves.', [RHINE.slug]))),
    );

    expect(await service.ask(QUESTION)).toEqual({ status: 'unknown' });
    expect(requests).toHaveLength(4);
    expect(searchSafetyPages).toHaveBeenCalledTimes(3);
  });

  it('S07.1 AC5 runs at most 3 tool calls per round and answers the rest with "skipped"', async () => {
    const { service, requests, searchSafetyPages, getSafetyPage } = setup(
      toolReply(search('c1'), search('c2'), read('c3'), read('c4', DANUBE.slug), search('c5')),
      toolReply(answer('c6', answered('Gloves.', [RHINE.slug, DANUBE.slug]))),
    );

    expect(await service.ask(QUESTION)).toEqual({
      status: 'answered',
      answer: 'Gloves.',
      sources: [RHINE],
    });
    expect(searchSafetyPages).toHaveBeenCalledTimes(2);
    expect(getSafetyPage).toHaveBeenCalledTimes(1);
    const tools = toolMessages(requests[1]!.messages);
    expect(tools.map((message) => message.role === 'tool' && message.toolCallId)).toEqual([
      'c1',
      'c2',
      'c3',
      'c4',
      'c5',
    ]);
    expect(tools.slice(3).map((message) => message.content)).toEqual([
      SKIPPED_TOOL_RESULT,
      SKIPPED_TOOL_RESULT,
    ]);
  });

  it('S07.1 AC5 answers an unknown tool and undecodable arguments with a short error', async () => {
    const { service, requests, searchSafetyPages } = setup(
      toolReply(call('c1', 'delete_everything', {}), call('c2', TOOL_NAMES.search, '{query')),
      toolReply(answer('c3', { status: 'unknown', answer: '', sources: [] })),
    );

    expect(await service.ask(QUESTION)).toEqual({ status: 'unknown' });
    const tools = toolMessages(requests[1]!.messages);
    expect(tools).toHaveLength(2);
    expect(tools[0]?.content).toMatch(/unknown tool/i);
    expect(searchSafetyPages).toHaveBeenCalledWith(undefined);
  });

  it('S07.1 AC5 lets a give_answer in a round with other calls end the question', async () => {
    const { service, requests, getSafetyPage } = setup(
      toolReply(read('c1'), answer('c2', answered('Gloves.', [RHINE.slug]))),
    );

    expect(await service.ask(QUESTION)).toEqual({ status: 'unknown' });
    expect(getSafetyPage).not.toHaveBeenCalled();
    expect(requests).toHaveLength(1);
  });

  it('S07.1 AC5 lets a provider failure propagate', async () => {
    const { service } = setup();

    await expect(service.ask(QUESTION)).rejects.toThrow('no more replies');
  });

  it('S07.1 AC6 returns HTML, Markdown links and images unchanged, with line breaks', async () => {
    const markup =
      '<b>Gloves</b> <script>alert(1)</script>\n[the page](/instruments/centrifuge-danube)\n![x](https://example.test/x.png)';
    const { service } = setup(
      toolReply(read('c1')),
      toolReply(answer('c2', answered(`  ${markup}\n`, [RHINE.slug]))),
    );

    expect(await service.ask(QUESTION)).toEqual({
      status: 'answered',
      answer: markup,
      sources: [RHINE],
    });
  });

  it('S07.1 AC6 cuts an answer longer than ANSWER_MAX', async () => {
    const { service } = setup(
      toolReply(read('c1')),
      toolReply(answer('c2', answered('a'.repeat(ANSWER_MAX + 50), [RHINE.slug]))),
    );

    const reply = await service.ask(QUESTION);

    expect(reply.status === 'answered' && reply.answer).toBe('a'.repeat(ANSWER_MAX));
  });
});

describe('AssistantService.ask when the model fails (S07.3)', () => {
  const BUSY = {
    status: 429,
    code: 'ASSISTANT_BUSY',
    message: 'The assistant is busy. Try again later.',
  };
  const SECRET = 'provider says: key sk-secret-123 is over quota';

  afterEach(() => {
    vi.restoreAllMocks();
  });

  /** The service with `provider`, room in the hour and the given deadline. */
  function withProvider(provider: LlmProvider, timeoutMs = 15_000) {
    const stubs = stubTools();
    const usage = stubUsage();
    const service = new AssistantService(provider, stubs.tools, usage.usage, stubConfig(timeoutMs));
    return { service, reserve: usage.reserve, ...stubs };
  }

  async function failureOf(work: Promise<unknown>): Promise<unknown> {
    return await work.then(
      () => undefined,
      (caught: unknown) => caught,
    );
  }

  it.each(['error', 'rate-limit', 'timeout', 'bad-response'] as const)(
    'S07.3 AC6 answers an LlmUnavailableError of kind %s with 429 ASSISTANT_BUSY and nothing from the provider',
    async (kind) => {
      const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
      const provider: LlmProvider = {
        complete: vi.fn(async () => {
          throw new LlmUnavailableError(kind, { cause: new Error(SECRET) });
        }),
      };
      const { service } = withProvider(provider);

      const error = await failureOf(service.ask(QUESTION));

      expect(error).toBeInstanceOf(AppException);
      expect(error).toMatchObject(BUSY);
      expect(JSON.stringify(error)).not.toContain('sk-secret');
      expect((error as AppException).cause).toBeUndefined();
      expect(warn).toHaveBeenCalledTimes(1);
      const line = String(warn.mock.calls[0]?.[0]);
      expect(line).toContain(kind);
      expect(line).not.toContain(QUESTION);
      expect(line).not.toContain('sk-secret');
    },
  );

  it('S07.3 AC6 maps a failure on a later round to 429 too', async () => {
    let calls = 0;
    const provider: LlmProvider = {
      complete: vi.fn(async () => {
        calls += 1;
        if (calls === 1) return toolReply(search('c1'));
        throw new LlmUnavailableError('error');
      }),
    };
    const { service, searchSafetyPages } = withProvider(provider);
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

    expect(await failureOf(service.ask(QUESTION))).toMatchObject(BUSY);
    expect(searchSafetyPages).toHaveBeenCalledTimes(1);
  });

  it('S07.3 AC6 ends a model call the provider never finishes at AI_TIMEOUT_MS, even if it ignores the signal', async () => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const provider: LlmProvider = { complete: vi.fn(() => new Promise<never>(() => undefined)) };
    const { service } = withProvider(provider, 100);
    const started = Date.now();

    const error = await failureOf(service.ask(QUESTION));

    expect(error).toMatchObject(BUSY);
    expect(Date.now() - started).toBeLessThan(1_000);
    expect(String(warn.mock.calls[0]?.[0])).toContain('timeout');
  });

  it('S07.3 AC6 gives every model call of the question the same signal, which aborts at AI_TIMEOUT_MS', async () => {
    const signals: AbortSignal[] = [];
    const provider: LlmProvider = {
      complete: vi.fn(async (_request: LlmRequest, signal: AbortSignal) => {
        signals.push(signal);
        await new Promise((resolve) => setTimeout(resolve, 60));
        return toolReply(search(`c${signals.length}`));
      }),
    };
    const { service } = withProvider(provider, 100);
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

    // Each call alone is within 100 ms; the question's calls together are not.
    expect(await failureOf(service.ask(QUESTION))).toMatchObject(BUSY);
    expect(signals.length).toBeGreaterThanOrEqual(2);
    expect(new Set(signals).size).toBe(1);
    expect(signals[0]?.aborted).toBe(true);
  });

  it('S07.3 AC6 does not call the model again once the deadline passed during a tool', async () => {
    const provider: LlmProvider = { complete: vi.fn(async () => toolReply(search('c1'))) };
    const { service, searchSafetyPages } = withProvider(provider, 100);
    searchSafetyPages.mockImplementation(async () => {
      await new Promise((resolve) => setTimeout(resolve, 150));
      return { text: '[]', results: [] };
    });
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

    expect(await failureOf(service.ask(QUESTION))).toMatchObject(BUSY);
    expect(provider.complete).toHaveBeenCalledTimes(1);
  });

  it('S07.3 AC6 answers the stand-in model with [[fake:slow]] with 429 at AI_TIMEOUT_MS', async () => {
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const { service } = withProvider(new FakeLlmProvider(), 100);

    expect(await failureOf(service.ask(`${QUESTION} [[fake:slow]]`))).toMatchObject(BUSY);
  });

  it('S07.3 AC6 keeps an error that is not a provider failure as it is', async () => {
    const provider: LlmProvider = { complete: vi.fn(async () => toolReply(search('c1'))) };
    const { service, searchSafetyPages } = withProvider(provider);
    const databaseError = new Error('connection terminated');
    searchSafetyPages.mockRejectedValue(databaseError);
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

    expect(await failureOf(service.ask(QUESTION))).toBe(databaseError);
    expect(warn).not.toHaveBeenCalled();
  });

  it('S07.3 AC4 counts a question once before the model fails', async () => {
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const provider: LlmProvider = {
      complete: vi.fn(async () => {
        throw new LlmUnavailableError('rate-limit');
      }),
    };
    const { service, reserve } = withProvider(provider);

    expect(await failureOf(service.ask(QUESTION))).toMatchObject(BUSY);
    expect(reserve).toHaveBeenCalledTimes(1);
  });
});

describe('AssistantService.ask when the provider refuses a reply without a tool call (S07.4 B1)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  /** Replies in order; `'no-tool-call'` throws that provider failure instead. */
  function refusingProvider(steps: (LlmResponse | 'no-tool-call')[]) {
    const requests: LlmRequest[] = [];
    const provider: LlmProvider = {
      complete: vi.fn(async (request: LlmRequest) => {
        requests.push(structuredClone(request));
        const step = steps[requests.length - 1];
        if (step === undefined) throw new Error('No more steps.');
        if (step === 'no-tool-call') throw new LlmUnavailableError('no-tool-call');
        return step;
      }),
    };
    const stubs = stubTools();
    const usage = stubUsage();
    const service = new AssistantService(provider, stubs.tools, usage.usage, stubConfig());
    return { service, requests, ...stubs };
  }

  it('S07.4 AC4 goes straight to the forced give_answer call, with the same messages, when round 3 is refused', async () => {
    const { service, requests } = refusingProvider([
      toolReply(search('c1')),
      toolReply(read('c2')),
      'no-tool-call',
      toolReply(answer('c3', answered('Heat-resistant gloves.', [RHINE.slug]))),
    ]);

    expect(await service.ask(QUESTION)).toEqual({
      status: 'answered',
      answer: 'Heat-resistant gloves.',
      sources: [RHINE],
    });
    expect(requests).toHaveLength(4);
    expect(requests.map((request) => request.toolChoice)).toEqual([
      'required',
      'required',
      'required',
      { name: TOOL_NAMES.answer },
    ]);
    expect(toolNames(requests[3]!)).toEqual([TOOL_NAMES.answer]);
    expect(requests[3]!.messages).toEqual(requests[2]!.messages);
  });

  it('S07.4 AC4 forces give_answer at once when round 1 is refused, without running a tool', async () => {
    const { service, requests, searchSafetyPages } = refusingProvider([
      'no-tool-call',
      toolReply(answer('c1', { status: 'unknown', answer: '', sources: [] })),
    ]);

    expect(await service.ask(QUESTION)).toEqual({ status: 'unknown' });
    expect(requests).toHaveLength(2);
    expect(requests[1]!.toolChoice).toEqual({ name: TOOL_NAMES.answer });
    expect(searchSafetyPages).not.toHaveBeenCalled();
  });

  it('S07.4 AC2 answers 429 ASSISTANT_BUSY when the forced give_answer call is refused too', async () => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const { service, requests } = refusingProvider(['no-tool-call', 'no-tool-call']);

    const error: unknown = await service.ask(QUESTION).then(
      () => undefined,
      (caught: unknown) => caught,
    );

    expect(error).toMatchObject({ status: 429, code: 'ASSISTANT_BUSY' });
    expect(requests).toHaveLength(2);
    expect(String(warn.mock.calls[0]?.[0])).toContain('no-tool-call');
  });
});
