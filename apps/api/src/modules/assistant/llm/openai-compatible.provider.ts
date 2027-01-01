import { Logger } from '@nestjs/common';
import { z } from 'zod';
import {
  type LlmFailureKind,
  type LlmMessage,
  type LlmProvider,
  type LlmRequest,
  type LlmResponse,
  type LlmToolChoice,
  type LlmToolDefinition,
  LlmUnavailableError,
} from './llm-provider';

/** Where the real model is and how to reach it (`AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL`). */
export interface OpenAiCompatibleSettings {
  baseUrl: string;
  apiKey: string;
  model: string;
}

/** The fixed generation settings of every call (S07.4 AC2, E07 design "The real model"). */
const GENERATION = {
  reasoning_effort: 'low',
  max_completion_tokens: 1024,
  temperature: 0,
} as const;

/** Only the reply fields the loop uses; unknown fields are dropped (E07-D4). */
const ChatCompletion = z.object({
  choices: z
    .array(
      z.object({
        message: z.object({
          content: z.string().nullish(),
          tool_calls: z
            .array(
              z.object({
                id: z.string(),
                function: z.object({ name: z.string(), arguments: z.string() }),
              }),
            )
            .nullish(),
        }),
      }),
    )
    .min(1),
});

/**
 * The real model (S07.4, E07-D4): one `POST <AI_BASE_URL>/chat/completions` per call with Node's
 * own `fetch`, no SDK, so the same code serves Groq, OpenRouter and Ollama. Every failure is an
 * `LlmUnavailableError`: 429 `rate-limit`; Groq's 400 `tool_use_failed` or `output_parse_failed`
 * (the model wrote no usable tool call) `no-tool-call`; another non-2xx or no connection `error`; the
 * deadline's abort `timeout`; a body it can't read `bad-response`. Neither the key nor the
 * conversation is put in an error or a log line; a non-2xx answer's log line adds only the
 * provider's error `type`, `code` and `message`, cut short (B1), never its other fields.
 */
export class OpenAiCompatibleProvider implements LlmProvider {
  private readonly logger = new Logger(OpenAiCompatibleProvider.name);

  constructor(private readonly settings: OpenAiCompatibleSettings) {}

  async complete(request: LlmRequest, signal: AbortSignal): Promise<LlmResponse> {
    const response = await this.post(request, signal);
    if (!response.ok) {
      const errorText = await readErrorBody(response, signal);
      const providerError = parseProviderError(errorText);
      this.logger.warn(
        `The model answered HTTP ${response.status}.${describeProviderError(providerError, this.settings.apiKey)}`,
      );
      throw new LlmUnavailableError(failureKind(response.status, providerError));
    }
    return toLlmResponse(await readJson(response, signal));
  }

  private async post(request: LlmRequest, signal: AbortSignal): Promise<Response> {
    try {
      return await fetch(`${this.settings.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.settings.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: this.settings.model,
          messages: request.messages.map(toChatMessage),
          tools: request.tools.map(toChatTool),
          tool_choice: toChatToolChoice(request.toolChoice),
          ...GENERATION,
        }),
        signal,
      });
    } catch (error) {
      // No `cause`: a network error's text may name the server, and nothing else is needed.
      throw new LlmUnavailableError(signal.aborted ? 'timeout' : 'error', {
        cause: errorName(error),
      });
    }
  }
}

function toChatMessage(message: LlmMessage) {
  switch (message.role) {
    case 'system':
    case 'user':
      return { role: message.role, content: message.content };
    case 'assistant':
      return {
        role: 'assistant',
        content: message.content,
        ...(message.toolCalls.length === 0
          ? {}
          : {
              tool_calls: message.toolCalls.map((call) => ({
                id: call.id,
                type: 'function',
                function: { name: call.name, arguments: call.arguments },
              })),
            }),
      };
    case 'tool':
      return { role: 'tool', tool_call_id: message.toolCallId, content: message.content };
  }
}

function toChatTool(tool: LlmToolDefinition) {
  return {
    type: 'function',
    function: { name: tool.name, description: tool.description, parameters: tool.parameters },
  };
}

function toChatToolChoice(choice: LlmToolChoice) {
  return choice === 'required' ? choice : { type: 'function', function: { name: choice.name } };
}

/** The reply's text and tool calls, or a `bad-response` failure. */
function toLlmResponse(body: unknown): LlmResponse {
  const parsed = ChatCompletion.safeParse(body);
  const message = parsed.success ? parsed.data.choices[0]?.message : undefined;
  if (message === undefined) throw new LlmUnavailableError('bad-response');
  return {
    content: message.content ?? null,
    toolCalls: (message.tool_calls ?? []).map((call) => ({
      id: call.id,
      name: call.function.name,
      arguments: call.function.arguments,
    })),
  };
}

/** The body as JSON: text that is not JSON is a `bad-response`, the abort a `timeout`. */
async function readJson(response: Response, signal: AbortSignal): Promise<unknown> {
  try {
    return (await response.json()) as unknown;
  } catch (error) {
    throw new LlmUnavailableError(signal.aborted ? 'timeout' : 'bad-response', {
      cause: errorName(error),
    });
  }
}

/** The longest provider error text put in a log line. */
export const PROVIDER_ERROR_LOG_MAX = 300;

/** Only the fields of an OpenAI-style error body that are used; `failed_generation` is not. */
const ProviderErrorBody = z.object({
  error: z.object({
    type: z.string().nullish(),
    code: z.union([z.string(), z.number()]).nullish(),
    message: z.string().nullish(),
  }),
});

type ProviderError = z.infer<typeof ProviderErrorBody>['error'];

/**
 * The codes with which Groq refuses the model's own output under `tool_choice` (B1): the model
 * wrote text, or a tool call it could not parse, where a tool call was required.
 */
const NO_TOOL_CALL_CODES: ReadonlySet<string> = new Set(['tool_use_failed', 'output_parse_failed']);

/** The `error` object of an error body, or `undefined` if the body is not one. */
function parseProviderError(text: string): ProviderError | undefined {
  let body: unknown;
  try {
    body = JSON.parse(text) as unknown;
  } catch {
    return undefined; // Not JSON (an HTML proxy page, say): nothing of it is used.
  }
  const parsed = ProviderErrorBody.safeParse(body);
  return parsed.success ? parsed.data.error : undefined;
}

/** 429 `rate-limit`; a 400 refusing the model's output `no-tool-call`; anything else `error`. */
function failureKind(status: number, providerError: ProviderError | undefined): LlmFailureKind {
  if (status === 429) return 'rate-limit';
  const code = providerError?.code;
  if (status === 400 && typeof code === 'string' && NO_TOOL_CALL_CODES.has(code)) {
    return 'no-tool-call';
  }
  return 'error';
}

/**
 * ` Provider error: type=…, code=…, message=…`, or `''` without them: one line, the key masked
 * even if the provider repeated it, at most `PROVIDER_ERROR_LOG_MAX` characters.
 */
function describeProviderError(providerError: ProviderError | undefined, apiKey: string): string {
  if (providerError === undefined) return '';
  const { type, code, message } = providerError;
  const parts = [
    type == null ? null : `type=${type}`,
    code == null ? null : `code=${code}`,
    message == null ? null : `message=${message}`,
  ].filter((part) => part !== null);
  if (parts.length === 0) return '';
  const text = parts
    .join(', ')
    .split(apiKey)
    .join('[key]')
    .replace(/\s+/g, ' ')
    .slice(0, PROVIDER_ERROR_LOG_MAX);
  return ` Provider error: ${text}`;
}

/** Reads an error body to the end as text, so the connection is freed. */
async function readErrorBody(response: Response, signal: AbortSignal): Promise<string> {
  try {
    return await response.text();
  } catch (error) {
    throw new LlmUnavailableError(signal.aborted ? 'timeout' : 'error', {
      cause: errorName(error),
    });
  }
}

/** Only the kind of a caught error (`TypeError`, `AbortError`), never its message. */
function errorName(error: unknown): string {
  return error instanceof Error ? error.name : typeof error;
}
