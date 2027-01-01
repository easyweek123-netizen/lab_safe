/**
 * The AI model behind the assistant (design doc D11, E07 design "API layer"). The service talks
 * to it only through this interface: `FakeLlmProvider` in every test, the OpenAI-compatible
 * client with a real key (S07.4). The shapes follow OpenAI's `chat/completions` with tools.
 */

/** One tool call the model asked for. `arguments` is the JSON text the model wrote. */
export interface LlmToolCall {
  id: string;
  name: string;
  arguments: string;
}

/** One message of the conversation sent to the model. */
export type LlmMessage =
  | { role: 'system'; content: string }
  | { role: 'user'; content: string }
  | { role: 'assistant'; content: string | null; toolCalls: LlmToolCall[] }
  | { role: 'tool'; toolCallId: string; content: string };

/** The JSON Schema of a tool's arguments: an object with named properties. */
export interface LlmToolParameters {
  type: 'object';
  properties: Record<string, unknown>;
  required: string[];
  additionalProperties: false;
}

/** A tool the model may call. */
export interface LlmToolDefinition {
  name: string;
  description: string;
  parameters: LlmToolParameters;
}

/** `required`: the model must call one of `tools`; `{ name }`: it must call that tool. */
export type LlmToolChoice = 'required' | { name: string };

export interface LlmRequest {
  messages: LlmMessage[];
  tools: LlmToolDefinition[];
  toolChoice: LlmToolChoice;
}

/** The model's reply: its text (if any) and the tool calls it asked for (maybe none). */
export interface LlmResponse {
  content: string | null;
  toolCalls: LlmToolCall[];
}

export interface LlmProvider {
  /**
   * One model call. `signal` aborts it: the deadline of the whole question (S07.3, E07-D5).
   * Every failure of the model itself is thrown as an `LlmUnavailableError` with its kind; the
   * service answers it with 429 `ASSISTANT_BUSY`.
   */
  complete(request: LlmRequest, signal: AbortSignal): Promise<LlmResponse>;
}

/**
 * Why the model gave no usable reply (S07.3 AC6). `no-tool-call`: the provider refused the
 * model's output because it held no tool call where one was required (Groq, B1).
 */
export type LlmFailureKind = 'error' | 'rate-limit' | 'timeout' | 'bad-response' | 'no-tool-call';

/**
 * The one error for every provider failure: an error reply or no connection (`error`), the
 * provider's own rate limit (`rate-limit`), the deadline (`timeout`), a body that can't be
 * read (`bad-response`) or the model's output refused for holding no tool call (`no-tool-call`). Its message is only the kind, so no provider text can leak through it.
 */
export class LlmUnavailableError extends Error {
  override name = 'LlmUnavailableError';

  constructor(
    readonly kind: LlmFailureKind,
    options?: ErrorOptions,
  ) {
    super(`The model is unavailable: ${kind}`, options);
  }
}

/** The Nest injection token of the `LlmProvider`. */
export const LLM_PROVIDER = Symbol('LLM_PROVIDER');
