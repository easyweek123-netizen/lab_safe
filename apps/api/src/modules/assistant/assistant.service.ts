import { ANSWER_MAX, type AssistantReply, type AssistantSource } from '@labsafe/shared';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';
import { AppException } from '../../common/app.exception';
import { APP_CONFIG, type AppConfig } from '../../common/config';
import { ALL_TOOLS, ANSWER_TOOL, SYSTEM_PROMPT, TOOL_NAMES } from './assistant-prompt';
import { AssistantTools } from './assistant-tools';
import { AssistantUsageService } from './assistant-usage.service';
import {
  LLM_PROVIDER,
  type LlmMessage,
  type LlmProvider,
  type LlmRequest,
  type LlmResponse,
  type LlmToolCall,
  LlmUnavailableError,
} from './llm/llm-provider';
import { checkSources } from './source-check';

/** Rounds in which the model may call the reading tools (design doc D12). */
export const MAX_TOOL_ROUNDS = 3;

/** Tool calls run per round; each further call gets `SKIPPED_TOOL_RESULT`. */
export const MAX_TOOL_CALLS_PER_ROUND = 3;

export const SKIPPED_TOOL_RESULT = `Skipped: at most ${MAX_TOOL_CALLS_PER_ROUND} tool calls run per round.`;
export const UNKNOWN_TOOL_RESULT = `Unknown tool. Use ${TOOL_NAMES.search}, ${TOOL_NAMES.read} or ${TOOL_NAMES.answer}.`;

/** `give_answer` arguments (API only, E07-D2). */
const GiveAnswerArguments = z.object({
  status: z.enum(['answered', 'unknown']),
  answer: z.string(),
  sources: z.array(z.string()),
});

const UNKNOWN: AssistantReply = { status: 'unknown' };

/** The 429 `ASSISTANT_BUSY` message (S07.3 API contract). */
export const ASSISTANT_BUSY_MESSAGE = 'The assistant is busy. Try again later.';

/**
 * The answer loop (S07.1, E07 design sequence diagram): rounds 1–3 offer all three tools with
 * `tool_choice: required`; if the model has not answered, a 4th call offers only `give_answer`,
 * forced (E07-D2). When the provider refuses a round's output for holding no tool call
 * (`no-tool-call`: on Groq the model wrote its answer as text, B1), that forced call comes at
 * once, with the same messages. The reply links only pages `get_safety_page` really read in this question.
 * The conversation and the "read" set live inside one `ask`, since the service is shared by
 * concurrent requests. Neither the question nor the answer is ever logged (NFR5).
 *
 * Before the first model call the question is counted in the hour's shared count (S07.3,
 * E07-D5); a full hour is 429 `ASSISTANT_BUSY` and the model is never called. A question that
 * reached the model stays counted whatever its reply.
 *
 * One deadline, `AI_TIMEOUT_MS`, covers every model call of the question (E07-D5). Every
 * `LlmUnavailableError` (provider error, provider rate limit, bad body, the deadline) is the
 * same 429 `ASSISTANT_BUSY` as a full hour, with one warning naming only the kind; any other
 * error (the database, a bug) propagates to the error filter as 500 `INTERNAL_ERROR`.
 */
@Injectable()
export class AssistantService {
  private readonly logger = new Logger(AssistantService.name);

  constructor(
    @Inject(LLM_PROVIDER) private readonly llm: LlmProvider,
    private readonly tools: AssistantTools,
    private readonly usage: AssistantUsageService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  async ask(question: string): Promise<AssistantReply> {
    if (!(await this.usage.reserve(new Date()))) throw busy();
    const signal = AbortSignal.timeout(this.config.AI_TIMEOUT_MS);
    try {
      return await this.answer(question, signal);
    } catch (error) {
      if (!(error instanceof LlmUnavailableError)) throw error;
      this.logger.warn(`The model was unavailable (${error.kind}); answered ASSISTANT_BUSY.`);
      throw busy();
    }
  }

  /** The tool loop of one question; every model call shares `signal`, its deadline. */
  private async answer(question: string, signal: AbortSignal): Promise<AssistantReply> {
    const messages: LlmMessage[] = [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: question },
    ];
    const read = new Map<string, AssistantSource>();

    for (let round = 1; round <= MAX_TOOL_ROUNDS + 1; round += 1) {
      const forced = round > MAX_TOOL_ROUNDS;
      const response = await this.complete(
        forced
          ? { messages, tools: [ANSWER_TOOL], toolChoice: { name: TOOL_NAMES.answer } }
          : { messages, tools: ALL_TOOLS, toolChoice: 'required' },
        signal,
      ).catch((error: unknown) => {
        // The provider refused a reply without a tool call (B1): go to the forced call.
        if (!forced && error instanceof LlmUnavailableError && error.kind === 'no-tool-call') {
          return null;
        }
        throw error;
      });
      if (response === null) {
        round = MAX_TOOL_ROUNDS;
        continue;
      }

      const answer = response.toolCalls.find((toolCall) => toolCall.name === TOOL_NAMES.answer);
      if (answer !== undefined) return this.finish(answer, read);
      // Plain text instead of a tool, or tools again on the forced call: no answer.
      if (response.toolCalls.length === 0 || forced) return UNKNOWN;

      messages.push({
        role: 'assistant',
        content: response.content,
        toolCalls: response.toolCalls,
      });
      // At most 3 calls run, one after the other, so a round is at most 3 small queries.
      for (const [index, toolCall] of response.toolCalls.entries()) {
        const content =
          index < MAX_TOOL_CALLS_PER_ROUND
            ? await this.runTool(toolCall, read)
            : SKIPPED_TOOL_RESULT;
        messages.push({ role: 'tool', toolCallId: toolCall.id, content });
      }
    }
    return UNKNOWN;
  }

  /**
   * One model call within the deadline: refused at once when it has passed, and ended when it
   * passes even if the provider ignores the signal. Its passing is a `timeout` failure.
   */
  private async complete(request: LlmRequest, signal: AbortSignal): Promise<LlmResponse> {
    try {
      signal.throwIfAborted();
      return await untilDeadline(this.llm.complete(request, signal), signal);
    } catch (error) {
      if (error instanceof LlmUnavailableError) throw error;
      if (signal.aborted) throw new LlmUnavailableError('timeout', { cause: error });
      throw error;
    }
  }

  /** Runs one reading tool; a page it really read joins `read`. Returns the model's text. */
  private async runTool(
    toolCall: LlmToolCall,
    read: Map<string, AssistantSource>,
  ): Promise<string> {
    const args = decodeArguments(toolCall.arguments);
    if (toolCall.name === TOOL_NAMES.search) {
      return (await this.tools.searchSafetyPages(args)).text;
    }
    if (toolCall.name === TOOL_NAMES.read) {
      const result = await this.tools.getSafetyPage(args);
      if (result.source !== null) read.set(result.source.slug, result.source);
      return result.text;
    }
    return UNKNOWN_TOOL_RESULT;
  }

  /** The reply from `give_answer`: checked sources, the answer trimmed and cut, or unknown. */
  private finish(
    toolCall: LlmToolCall,
    read: ReadonlyMap<string, AssistantSource>,
  ): AssistantReply {
    const parsed = GiveAnswerArguments.safeParse(decodeArguments(toolCall.arguments));
    if (!parsed.success || parsed.data.status === 'unknown') return UNKNOWN;
    const answer = parsed.data.answer.trim().slice(0, ANSWER_MAX);
    const sources = checkSources(parsed.data.sources, read);
    if (answer === '' || sources.length === 0) return UNKNOWN;
    return { status: 'answered', answer, sources };
  }
}

function busy(): AppException {
  return new AppException(429, 'ASSISTANT_BUSY', ASSISTANT_BUSY_MESSAGE);
}

/** `work`'s result, or a `timeout` failure as soon as `signal` aborts, whichever comes first. */
function untilDeadline<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(new LlmUnavailableError('timeout'));
    signal.addEventListener('abort', onAbort, { once: true });
    work.then(
      (value) => {
        signal.removeEventListener('abort', onAbort);
        resolve(value);
      },
      (error: unknown) => {
        signal.removeEventListener('abort', onAbort);
        reject(error);
      },
    );
  });
}

/** The model's argument text as JSON, or `undefined` if it isn't JSON (the tools refuse it). */
function decodeArguments(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}
