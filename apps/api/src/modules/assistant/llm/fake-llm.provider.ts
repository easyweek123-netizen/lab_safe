import { AssistantSource } from '@labsafe/shared';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { TOOL_NAMES } from '../assistant-prompt';
import {
  type LlmMessage,
  type LlmProvider,
  type LlmRequest,
  type LlmResponse,
  type LlmToolCall,
  LlmUnavailableError,
} from './llm-provider';

/** `[[fake:<trigger>]]` in the question: forces one of the edge cases (E07 design). */
const TRIGGER = /\[\[fake:([^\]]*)\]\]/g;

/** Words that never count as "shared with the question" when quoting a page. */
// prettier-ignore
const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'at', 'be', 'by', 'can', 'do', 'does', 'for', 'how', 'i', 'in', 'is',
  'it', 'me', 'my', 'need', 'of', 'on', 'or', 'should', 'that', 'the', 'this', 'to', 'use',
  'we', 'what', 'when', 'where', 'which', 'who', 'why', 'with', 'you', 'your',
]);

const MARKUP = [
  '<b>Warning</b> <script>alert("fake")</script> <a href="javascript:alert(1)">click</a>',
  '[Open the page](https://example.test/page)',
  '![Pictogram](https://example.test/pictogram.png)',
].join('\n');

const NO_ANSWER_TEXT = 'Wear gloves. (The stand-in model wrote text instead of calling a tool.)';
const CITED_TEXT = 'See the cited safety page.';
const LOOP_CALLS_PER_ROUND = 4;
const PAGE_HEADER = 'Safety page: ';

const SearchResults = z.array(AssistantSource);

interface Triggers {
  cite: string | null;
  markup: boolean;
  noAnswer: boolean;
  loop: boolean;
  /** `provider-error`, `rate-limit` or `slow`: the model fails (S07.3 AC6). */
  failure: 'provider-error' | 'rate-limit' | 'slow' | null;
}

/** A tool call the model made earlier in the conversation, with the result it was given. */
interface ToolExchange {
  call: LlmToolCall;
  result: string;
}

/**
 * The stand-in model (E07 design "The stand-in model"), used by every test and by default. It is
 * stateless and decides only from the request: it searches the question, reads the first
 * result, then answers with the read lines that share a word with the question, citing that
 * slug; no result → `unknown`. Triggers in the question force the edge cases: `cite=<slug>`,
 * `markup`, `no-answer`, `loop`, and from S07.3 the failures: `provider-error` and
 * `rate-limit` throw `LlmUnavailableError` at once, `slow` never answers and throws it with
 * `timeout` when its abort signal fires. No network, no timer.
 */
@Injectable()
export class FakeLlmProvider implements LlmProvider {
  async complete(request: LlmRequest, signal: AbortSignal): Promise<LlmResponse> {
    const question = firstUserMessage(request.messages);
    const triggers = readTriggers(question);
    if (triggers.failure === 'provider-error') throw new LlmUnavailableError('error');
    if (triggers.failure === 'rate-limit') throw new LlmUnavailableError('rate-limit');
    if (triggers.failure === 'slow') return await untilAborted(signal);
    const query = question.replace(TRIGGER, ' ').replace(/\s+/g, ' ').trim();
    const round = request.messages.filter((message) => message.role === 'assistant').length + 1;
    const id = (index: number) => `fake-${round}-${index + 1}`;
    const exchanges = toolExchanges(request.messages);
    const forced = request.toolChoice !== 'required';

    if (triggers.noAnswer) return { content: NO_ANSWER_TEXT, toolCalls: [] };
    if (!forced && triggers.loop) {
      const calls = Array.from({ length: LOOP_CALLS_PER_ROUND }, (_, index) =>
        toolCall(id(index), TOOL_NAMES.search, { query }),
      );
      return { content: null, toolCalls: calls };
    }

    const reading = exchanges.findLast((exchange) => exchange.call.name === TOOL_NAMES.read);
    const searching = exchanges.findLast((exchange) => exchange.call.name === TOOL_NAMES.search);
    if (!forced && reading === undefined) {
      if (searching === undefined) {
        return { content: null, toolCalls: [toolCall(id(0), TOOL_NAMES.search, { query })] };
      }
      const first = searchResults(searching.result)[0];
      if (first !== undefined) {
        return {
          content: null,
          toolCalls: [toolCall(id(0), TOOL_NAMES.read, { slug: first.slug })],
        };
      }
    }
    return {
      content: null,
      toolCalls: [toolCall(id(0), TOOL_NAMES.answer, answer(query, reading, triggers))],
    };
  }
}

/** `give_answer` arguments from the page read (if any) and the triggers. */
function answer(query: string, reading: ToolExchange | undefined, triggers: Triggers) {
  const page = reading?.result.startsWith(PAGE_HEADER) === true ? reading : undefined;
  const lines = page === undefined ? [] : sharedLines(query, page.result);
  if (triggers.cite !== null) {
    return {
      status: 'answered',
      answer: lines.length === 0 ? CITED_TEXT : lines.join('\n'),
      sources: [triggers.cite],
    };
  }
  if (page === undefined || lines.length === 0) {
    return { status: 'unknown', answer: '', sources: [] };
  }
  const text = lines.join('\n');
  return {
    status: 'answered',
    answer: triggers.markup ? `${MARKUP}\n${text}` : text,
    sources: [readSlug(page.call)],
  };
}

/** The lines of a read page (but its header) that share a word with the question. */
function sharedLines(query: string, pageText: string): string[] {
  const asked = new Set(words(query));
  return pageText
    .split('\n')
    .filter((line) => !line.startsWith(PAGE_HEADER))
    .filter((line) => words(line).some((word) => asked.has(word)));
}

function words(text: string): string[] {
  return (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter(
    (word) => !STOP_WORDS.has(word),
  );
}

function readTriggers(question: string): Triggers {
  const triggers: Triggers = {
    cite: null,
    markup: false,
    noAnswer: false,
    loop: false,
    failure: null,
  };
  for (const [, trigger = ''] of question.matchAll(TRIGGER)) {
    if (trigger.startsWith('cite=')) triggers.cite = trigger.slice('cite='.length);
    if (trigger === 'markup') triggers.markup = true;
    if (trigger === 'no-answer') triggers.noAnswer = true;
    if (trigger === 'loop') triggers.loop = true;
    if (trigger === 'provider-error' || trigger === 'rate-limit' || trigger === 'slow') {
      triggers.failure = trigger;
    }
  }
  return triggers;
}

/** Never resolves; rejects with a `timeout` failure once `signal` aborts (`[[fake:slow]]`). */
function untilAborted(signal: AbortSignal): Promise<never> {
  return new Promise((_, reject) => {
    const fail = () => reject(new LlmUnavailableError('timeout'));
    if (signal.aborted) fail();
    else signal.addEventListener('abort', fail, { once: true });
  });
}

function firstUserMessage(messages: LlmMessage[]): string {
  for (const message of messages) {
    if (message.role === 'user') return message.content;
  }
  return '';
}

/** Every earlier tool call paired with its result, in the order of the conversation. */
function toolExchanges(messages: LlmMessage[]): ToolExchange[] {
  const calls = new Map<string, LlmToolCall>();
  const exchanges: ToolExchange[] = [];
  for (const message of messages) {
    if (message.role === 'assistant') {
      for (const call of message.toolCalls) calls.set(call.id, call);
    }
    if (message.role === 'tool') {
      const call = calls.get(message.toolCallId);
      if (call !== undefined) exchanges.push({ call, result: message.content });
    }
  }
  return exchanges;
}

/** The `{ slug, name }` list of a search result, or none for "no match" or an error text. */
function searchResults(result: string): AssistantSource[] {
  const parsed = SearchResults.safeParse(parseJson(result));
  return parsed.success ? parsed.data : [];
}

function readSlug(call: LlmToolCall): string {
  const parsed = z.object({ slug: z.string() }).safeParse(parseJson(call.arguments));
  return parsed.success ? parsed.data.slug : '';
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

function toolCall(id: string, name: string, args: unknown): LlmToolCall {
  return { id, name, arguments: JSON.stringify(args) };
}
