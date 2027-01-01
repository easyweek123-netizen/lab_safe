import { type AssistantSource, InstrumentSlugParam, SEARCH_TEXT_MAX } from '@labsafe/shared';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { AppException } from '../../common/app.exception';
import { PublishedInstrumentsQuery } from '../instruments/published-instruments.query';
import { toSafetyPageText } from './safety-page-text';

/** `search_safety_pages` arguments: the query, trimmed, 1 to 200 characters (S07.1 contract). */
const SearchArguments = z.object({ query: z.string().trim().min(1).max(SEARCH_TEXT_MAX) });

export const NO_SEARCH_RESULT = 'No published safety page matches this search.';
export const NO_PUBLISHED_PAGE = 'No published safety page has this address.';
const INVALID_QUERY = `Invalid arguments: "query" must be text of 1 to ${SEARCH_TEXT_MAX} characters.`;
const INVALID_SLUG = 'Invalid arguments: "slug" must be a safety page address.';

/** What `search_safety_pages` gives the model (`text`) and the pages it found. */
export interface SearchToolResult {
  text: string;
  results: AssistantSource[];
}

/** What `get_safety_page` gives the model (`text`), and the page it read, or `null`. */
export interface ReadToolResult {
  text: string;
  source: AssistantSource | null;
}

/**
 * The assistant's two reading tools (S07.1 AC4). Both read only through
 * `PublishedInstrumentsQuery`, so they see the live versions of published pages and nothing
 * else, the same for everyone (E07-D1). Arguments come from the model, so they are parsed here
 * and a bad one gives a short error text instead of an exception.
 */
@Injectable()
export class AssistantTools {
  constructor(private readonly published: PublishedInstrumentsQuery) {}

  /** `search_safety_pages { query }`: at most 5 `{ slug, name }`, as JSON text for the model. */
  async searchSafetyPages(args: unknown): Promise<SearchToolResult> {
    const parsed = SearchArguments.safeParse(args);
    if (!parsed.success) return { text: INVALID_QUERY, results: [] };
    const results = await this.published.searchText(parsed.data.query);
    return { text: results.length === 0 ? NO_SEARCH_RESULT : JSON.stringify(results), results };
  }

  /**
   * `get_safety_page { slug }`: the live version as compact text, and `source` with the live
   * name. A slug with no published page (unknown, pending, rejected or deleted) is not read.
   */
  async getSafetyPage(args: unknown): Promise<ReadToolResult> {
    const parsed = InstrumentSlugParam.safeParse(args);
    if (!parsed.success) return { text: INVALID_SLUG, source: null };
    try {
      const page = await this.published.findBySlug(parsed.data.slug);
      return {
        text: toSafetyPageText(page),
        source: { slug: page.slug, name: page.page.content.name },
      };
    } catch (error) {
      if (error instanceof AppException && error.status === 404) {
        return { text: NO_PUBLISHED_PAGE, source: null };
      }
      throw error;
    }
  }
}
