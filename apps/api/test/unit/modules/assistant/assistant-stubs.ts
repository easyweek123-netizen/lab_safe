import type { AssistantSource } from '@labsafe/shared';
import { vi } from 'vitest';
import type { AppConfig } from '../../../../src/common/config';
import type { AssistantTools } from '../../../../src/modules/assistant/assistant-tools';
import type { AssistantUsageService } from '../../../../src/modules/assistant/assistant-usage.service';
import type {
  LlmProvider,
  LlmRequest,
  LlmResponse,
  LlmToolCall,
} from '../../../../src/modules/assistant/llm/llm-provider';

// Stand-ins for the unit tests of the answer loop: no database, no network.

export const RHINE: AssistantSource = {
  slug: 'hot-plate-stirrer-rhine',
  name: 'Hot plate stirrer Rhine',
};
export const DANUBE: AssistantSource = { slug: 'centrifuge-danube', name: 'Centrifuge Danube' };

export const RHINE_TEXT = [
  `Safety page: ${RHINE.slug}`,
  `Name: ${RHINE.name}`,
  'Category: Heating / thermal',
  'Protective equipment (PPE):',
  '- Heat-resistant gloves: Leather, to the wrist.',
  '- Safety glasses',
  'Do NOT: Do NOT heat flammable solvents.',
].join('\n');

export const DANUBE_TEXT = [`Safety page: ${DANUBE.slug}`, `Name: ${DANUBE.name}`].join('\n');

const PAGES: Record<string, { source: AssistantSource; text: string }> = {
  [RHINE.slug]: { source: RHINE, text: RHINE_TEXT },
  [DANUBE.slug]: { source: DANUBE, text: DANUBE_TEXT },
};

/**
 * `AssistantTools` with two published pages. The search finds Rhine for any query that has
 * "rhine", "gloves" or "hot" in it and both for "lab"; the read knows both pages.
 */
export function stubTools() {
  const searchSafetyPages = vi.fn(async (args: unknown) => {
    const query = typeof args === 'object' && args !== null && 'query' in args ? args.query : null;
    if (typeof query !== 'string' || query.trim() === '') {
      return { text: 'Invalid arguments: "query" must be text.', results: [] };
    }
    const lower = query.toLowerCase();
    const results: AssistantSource[] = [];
    if (/rhine|gloves|hot|lab/.test(lower)) results.push(RHINE);
    if (/danube|lab/.test(lower)) results.push(DANUBE);
    return {
      text:
        results.length === 0
          ? 'No published safety page matches this search.'
          : JSON.stringify(results),
      results,
    };
  });
  const getSafetyPage = vi.fn(async (args: unknown) => {
    const slug = typeof args === 'object' && args !== null && 'slug' in args ? args.slug : null;
    const page = typeof slug === 'string' ? PAGES[slug] : undefined;
    if (page === undefined) {
      return { text: 'No published safety page has this address.', source: null };
    }
    return { text: page.text, source: page.source };
  });
  const tools = { searchSafetyPages, getSafetyPage } as unknown as AssistantTools;
  return { tools, searchSafetyPages, getSafetyPage };
}

/**
 * `AssistantUsageService` with room left in the hour (`left` questions; unlimited by default).
 * Records the time of every reservation.
 */
export function stubUsage(left = Number.POSITIVE_INFINITY) {
  let remaining = left;
  const reserve = vi.fn<(now: Date) => Promise<boolean>>(async () => {
    if (remaining <= 0) return false;
    remaining -= 1;
    return true;
  });
  const usage = { reserve } as unknown as AssistantUsageService;
  return { usage, reserve };
}

/** The settings `AssistantService` reads: the question's deadline (15 s unless given). */
export function stubConfig(timeoutMs = 15_000): AppConfig {
  return { AI_TIMEOUT_MS: timeoutMs } as AppConfig;
}

/** A tool call with its arguments as JSON text. */
export function call(id: string, name: string, args: unknown): LlmToolCall {
  return { id, name, arguments: typeof args === 'string' ? args : JSON.stringify(args) };
}

export function toolReply(...toolCalls: LlmToolCall[]): LlmResponse {
  return { content: null, toolCalls };
}

/**
 * A provider that answers with `replies` in order and records every request (a copy, since
 * the service keeps adding to its conversation) and signal. Runs out → it throws.
 */
export function scriptedProvider(replies: LlmResponse[]) {
  const requests: LlmRequest[] = [];
  const signals: AbortSignal[] = [];
  const provider: LlmProvider = {
    complete: vi.fn(async (request: LlmRequest, signal: AbortSignal) => {
      requests.push(structuredClone(request));
      signals.push(signal);
      const reply = replies[requests.length - 1];
      if (reply === undefined) throw new Error('The scripted provider has no more replies.');
      return reply;
    }),
  };
  return { provider, requests, signals };
}

/** Wraps a provider and records a copy of every request it is given. */
export function recordingProvider(inner: LlmProvider) {
  const requests: LlmRequest[] = [];
  const replies: LlmResponse[] = [];
  const provider: LlmProvider = {
    complete: async (request, signal) => {
      requests.push(structuredClone(request));
      const reply = await inner.complete(request, signal);
      replies.push(structuredClone(reply));
      return reply;
    },
  };
  return { provider, requests, replies };
}
