import { SEARCH_TEXT_MAX } from '@labsafe/shared';
import type { LlmToolDefinition } from './llm/llm-provider';

// What the model is told (S07.1 API contract, E07 design "API layer", E07-D2).

export const TOOL_NAMES = {
  search: 'search_safety_pages',
  read: 'get_safety_page',
  answer: 'give_answer',
} as const;

export const SYSTEM_PROMPT = [
  'You are the safety assistant of a university chemistry lab. You answer one question about the',
  "lab's instruments, in English, using only the approved safety pages.",
  `1. Use ${TOOL_NAMES.search} to find pages, and ${TOOL_NAMES.read} to read a page.`,
  `2. Answer only from pages you read with ${TOOL_NAMES.read} for this question. Never use your`,
  '   own knowledge, and never guess.',
  `3. Write the answer in ${TOOL_NAMES.answer}'s "answer" as plain text: no Markdown, no HTML,`,
  '   no links. Keep it short.',
  `4. If the pages you read don't answer the question, the status is "unknown".`,
  '5. In "sources", list the slug of each page you read and used for the answer.',
  `6. Every reply is a tool call; never reply with text alone. Finish by calling ${TOOL_NAMES.answer},`,
  '   also when the status is "unknown".',
].join('\n');

export const SEARCH_TOOL: LlmToolDefinition = {
  name: TOOL_NAMES.search,
  description:
    'Search the approved safety pages. Returns at most 5 pages as { slug, name }, best first.',
  parameters: {
    type: 'object',
    properties: {
      query: {
        type: 'string',
        maxLength: SEARCH_TEXT_MAX,
        description: 'Words to look for, such as the instrument name and the topic.',
      },
    },
    required: ['query'],
    additionalProperties: false,
  },
};

export const READ_TOOL: LlmToolDefinition = {
  name: TOOL_NAMES.read,
  description: 'Read the approved safety page with this slug: every section, as text.',
  parameters: {
    type: 'object',
    properties: {
      slug: { type: 'string', description: 'The slug of a page from the search.' },
    },
    required: ['slug'],
    additionalProperties: false,
  },
};

export const ANSWER_TOOL: LlmToolDefinition = {
  name: TOOL_NAMES.answer,
  description: 'Give the final answer to the question. Call it exactly once, at the end.',
  parameters: {
    type: 'object',
    properties: {
      status: {
        type: 'string',
        enum: ['answered', 'unknown'],
        description: '"unknown" if the pages you read do not answer the question.',
      },
      answer: { type: 'string', description: 'The answer in plain text; empty if unknown.' },
      sources: {
        type: 'array',
        items: { type: 'string' },
        description: 'The slugs of the pages you read and used.',
      },
    },
    required: ['status', 'answer', 'sources'],
    additionalProperties: false,
  },
};

/** Rounds 1–3 offer every tool; the 4th call offers only `give_answer` (E07-D2). */
export const ALL_TOOLS: LlmToolDefinition[] = [SEARCH_TOOL, READ_TOOL, ANSWER_TOOL];
