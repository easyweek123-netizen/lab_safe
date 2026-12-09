import type { DeletedInstrument } from '@labsafe/shared';

/** The answer to a delete: the page's former address and its live version's name (S05.3 AC3). */
export function toDeletedInstrumentResponse(slug: string, name: string): DeletedInstrument {
  return { slug, name };
}
