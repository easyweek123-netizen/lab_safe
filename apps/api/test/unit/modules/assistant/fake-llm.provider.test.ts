import { describe, expect, it } from 'vitest';
import { TOOL_NAMES } from '../../../../src/modules/assistant/assistant-prompt';
import { AssistantService } from '../../../../src/modules/assistant/assistant.service';
import { FakeLlmProvider } from '../../../../src/modules/assistant/llm/fake-llm.provider';
import {
  type LlmProvider,
  type LlmRequest,
  LlmUnavailableError,
} from '../../../../src/modules/assistant/llm/llm-provider';
import { RHINE, recordingProvider, stubConfig, stubTools, stubUsage } from './assistant-stubs';

const QUESTION = 'Which gloves do I need for the Hot plate stirrer Rhine?';

/** The real loop with the stand-in model and two stubbed pages. */
function setup() {
  const recording = recordingProvider(new FakeLlmProvider());
  const stubs = stubTools();
  const service = new AssistantService(
    recording.provider,
    stubs.tools,
    stubUsage().usage,
    stubConfig(),
  );
  return { service, ...recording, ...stubs };
}

describe('FakeLlmProvider', () => {
  it('S07.1 AC2 searches the question, reads the first result and quotes the lines sharing a word', async () => {
    const { service, searchSafetyPages, getSafetyPage, requests } = setup();

    const reply = await service.ask(QUESTION);

    expect(searchSafetyPages).toHaveBeenCalledWith({ query: QUESTION });
    expect(getSafetyPage).toHaveBeenCalledWith({ slug: RHINE.slug });
    expect(requests).toHaveLength(3);
    expect(reply).toEqual({
      status: 'answered',
      answer: 'Name: Hot plate stirrer Rhine\n- Heat-resistant gloves: Leather, to the wrist.',
      sources: [RHINE],
    });
  });

  it('S07.1 AC2 is stateless: the same messages give the same reply', async () => {
    const fake: LlmProvider = new FakeLlmProvider();
    const request: LlmRequest = {
      messages: [
        { role: 'system', content: 'prompt' },
        { role: 'user', content: QUESTION },
      ],
      tools: [],
      toolChoice: 'required',
    };
    const signal = new AbortController().signal;

    const first = await fake.complete(request, signal);
    const second = await fake.complete(request, signal);

    expect(second).toEqual(first);
    expect(first.toolCalls.map((toolCall) => toolCall.name)).toEqual([TOOL_NAMES.search]);
  });

  it('S07.1 AC3 answers unknown when the search finds nothing', async () => {
    const { service, getSafetyPage } = setup();

    expect(await service.ask('Does the zebra bite?')).toEqual({ status: 'unknown' });
    expect(getSafetyPage).not.toHaveBeenCalled();
  });

  it('S07.1 AC3 answers unknown when no line of the read page shares a word with the question', async () => {
    const { service, getSafetyPage } = setup();

    // "lab" finds both pages; nothing on the first one has "lab" or "zebra".
    expect(await service.ask('lab zebra')).toEqual({ status: 'unknown' });
    expect(getSafetyPage).toHaveBeenCalledTimes(1);
  });

  it('S07.1 AC5 strips the triggers before searching', async () => {
    const { service, searchSafetyPages } = setup();

    await service.ask(`[[fake:cite=centrifuge-danube]] ${QUESTION} [[fake:markup]]`);

    expect(searchSafetyPages).toHaveBeenCalledWith({ query: QUESTION });
  });

  it('S07.1 AC5 cite=<slug> cites a page it did not read, which is dropped', async () => {
    const { service, replies, getSafetyPage } = setup();

    const reply = await service.ask(`${QUESTION} [[fake:cite=centrifuge-danube]]`);

    expect(getSafetyPage).toHaveBeenCalledWith({ slug: RHINE.slug });
    const last = replies.at(-1)?.toolCalls[0];
    expect(last?.name).toBe(TOOL_NAMES.answer);
    expect(JSON.parse(last?.arguments ?? '{}')).toMatchObject({ sources: ['centrifuge-danube'] });
    expect(reply).toEqual({ status: 'unknown' });
  });

  it('S07.1 AC5 no-answer writes plain text instead of calling give_answer', async () => {
    const { service, replies } = setup();

    expect(await service.ask(`[[fake:no-answer]] ${QUESTION}`)).toEqual({ status: 'unknown' });
    expect(replies).toHaveLength(1);
    expect(replies[0]?.toolCalls).toEqual([]);
    expect(replies[0]?.content).not.toBeNull();
  });

  it('S07.1 AC5 loop keeps searching until it gets the forced 4th call, with extra calls skipped', async () => {
    const { service, requests, replies, searchSafetyPages } = setup();

    expect(await service.ask(`[[fake:loop]] ${QUESTION}`)).toEqual({ status: 'unknown' });
    expect(requests).toHaveLength(4);
    for (const reply of replies.slice(0, 3)) {
      expect(reply.toolCalls.length).toBeGreaterThan(3);
      expect(reply.toolCalls.every((toolCall) => toolCall.name === TOOL_NAMES.search)).toBe(true);
    }
    expect(searchSafetyPages).toHaveBeenCalledTimes(9);
    expect(replies[3]?.toolCalls.map((toolCall) => toolCall.name)).toEqual([TOOL_NAMES.answer]);
  });

  it('S07.1 AC6 markup answers with HTML, a Markdown link and an image', async () => {
    const { service } = setup();

    const reply = await service.ask(`${QUESTION} [[fake:markup]]`);

    expect(reply.status).toBe('answered');
    const answer = reply.status === 'answered' ? reply.answer : '';
    expect(answer).toContain('<script>');
    expect(answer).toMatch(/\[[^\]]+\]\([^)]+\)/);
    expect(answer).toMatch(/!\[[^\]]*\]\([^)]+\)/);
    expect(answer).toContain('\n');
    expect(reply.status === 'answered' && reply.sources).toEqual([RHINE]);
  });
});

describe('FakeLlmProvider failures (S07.3)', () => {
  const ask = (question: string): LlmRequest => ({
    messages: [{ role: 'user', content: question }],
    tools: [],
    toolChoice: 'required',
  });

  async function failureOf(work: Promise<unknown>): Promise<unknown> {
    return await work.then(
      () => undefined,
      (caught: unknown) => caught,
    );
  }

  it.each([
    ['provider-error', 'error'],
    ['rate-limit', 'rate-limit'],
  ] as const)('S07.3 AC6 %s throws LlmUnavailableError with kind %s', async (trigger, kind) => {
    const model = new FakeLlmProvider();

    const error = await failureOf(
      model.complete(ask(`${QUESTION} [[fake:${trigger}]]`), new AbortController().signal),
    );

    expect(error).toBeInstanceOf(LlmUnavailableError);
    expect(error).toMatchObject({ kind });
  });

  it('S07.3 AC6 slow answers nothing until its signal aborts, then fails with timeout', async () => {
    const model = new FakeLlmProvider();
    const controller = new AbortController();
    let settled = false;
    const work = model.complete(ask(`[[fake:slow]] ${QUESTION}`), controller.signal);
    void work.then(
      () => (settled = true),
      () => (settled = true),
    );

    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(settled).toBe(false);
    controller.abort();

    const error = await failureOf(work);
    expect(error).toBeInstanceOf(LlmUnavailableError);
    expect(error).toMatchObject({ kind: 'timeout' });
  });

  it('S07.3 AC6 slow fails at once with an already aborted signal', async () => {
    const error = await failureOf(
      new FakeLlmProvider().complete(ask(`${QUESTION} [[fake:slow]]`), AbortSignal.abort()),
    );

    expect(error).toMatchObject({ kind: 'timeout' });
  });
});
