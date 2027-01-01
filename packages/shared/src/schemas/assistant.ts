import { z } from 'zod';

// The AI assistant (S07.1 API contract, E07 design "API layer"): one question in, one reply out.

/** The longest question, counted after trimming (S07.1 AC7). */
export const QUESTION_MAX = 500;

/** The longest answer the server returns; a longer one is cut (S07.1 AC6, E07 open question F). */
export const ANSWER_MAX = 4000;

/** `POST /api/assistant/ask`: the question, trimmed, 1 to `QUESTION_MAX` characters. */
export const AskAssistantRequest = z.object({
  question: z.string().trim().min(1).max(QUESTION_MAX),
});
export type AskAssistantRequest = z.infer<typeof AskAssistantRequest>;

/** One page the answer came from: its address and its live version's name. */
export const AssistantSource = z.object({
  slug: z.string().min(1),
  name: z.string(),
});
export type AssistantSource = z.infer<typeof AssistantSource>;

/**
 * `POST /api/assistant/ask` → 200: an answer with at least one page it was read from, or
 * "I don't know" (`unknown`).
 */
export const AssistantReply = z.discriminatedUnion('status', [
  z.object({
    status: z.literal('answered'),
    answer: z.string().min(1).max(ANSWER_MAX),
    sources: z.array(AssistantSource).min(1),
  }),
  z.object({ status: z.literal('unknown') }),
]);
export type AssistantReply = z.infer<typeof AssistantReply>;
