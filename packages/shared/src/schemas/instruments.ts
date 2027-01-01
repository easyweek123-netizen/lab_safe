import { z } from 'zod';
import { Category, HazardLevel, HazardType, ProtectiveEquipmentItem } from '../lists';
import { LabRoom } from './meta';
import { SafetyPageContent } from './safety-page';

// The one shape `SafetyPageView` renders, for the admin's preview and the public page
// (E04-D1, S04.1 API contract). Built on the server, so the view needs no other request.

/** The latest approval of a page; `null` while the page has never been approved. */
export const LastApproved = z.object({
  /** ISO 8601 date-time in UTC. */
  at: z.iso.datetime(),
  approverName: z.string(),
});
export type LastApproved = z.infer<typeof LastApproved>;

export const SafetyPageDisplay = z.object({
  content: SafetyPageContent,
  labRoom: LabRoom,
  lastApproved: LastApproved.nullable(),
});
export type SafetyPageDisplay = z.infer<typeof SafetyPageDisplay>;

/** `:slug` of `GET /api/instruments/:slug`; any other text is simply not found (S04.2). */
export const InstrumentSlugParam = z.object({
  slug: z.string().min(1).max(200),
});
export type InstrumentSlugParam = z.infer<typeof InstrumentSlugParam>;

/**
 * `GET /api/instruments/:slug`: a published page for anyone. No contributor, email, review note
 * or version (S04.2 AC4); `lastApproved` is always set here.
 */
export const PublishedSafetyPage = z.object({
  slug: z.string().min(1),
  page: SafetyPageDisplay.extend({
    lastApproved: LastApproved,
  }),
});
export type PublishedSafetyPage = z.infer<typeof PublishedSafetyPage>;

/**
 * `DELETE /api/admin/instruments/:slug` → 200: the deleted page's address and the name of its
 * live version, for "<name> was deleted." (S05.3 AC3).
 */
export const DeletedInstrument = z.object({
  slug: z.string().min(1),
  name: z.string().min(1),
});
export type DeletedInstrument = z.infer<typeof DeletedInstrument>;

// Search (S06.1 / S06.2 API contract, E06 design "API layer").

/** The longest search text, counted after trimming (S06.1 AC11). */
export const SEARCH_TEXT_MAX = 200;

/** The most values one filter may hold after duplicates are removed (S06.2 AC6, E06-D5). */
export const FILTER_VALUES_MAX = 50;

/**
 * One search filter: Express's `simple` parser gives a string for one value and an array for a
 * repeated key. Either becomes a list of 1 to `FILTER_VALUES_MAX` unique values; one bad or empty
 * value fails the whole query. No `[]` or comma syntax (E06-D5).
 */
function searchFilter<Item extends z.ZodType>(item: Item) {
  return z
    .union([item, z.array(item)])
    .transform((value) => {
      const list = (Array.isArray(value) ? value : [value]) as z.output<Item>[];
      return [...new Set(list)];
    })
    .refine((list) => list.length >= 1 && list.length <= FILTER_VALUES_MAX, {
      message: `Must have between 1 and ${FILTER_VALUES_MAX} values`,
    })
    .optional();
}

/**
 * `GET /api/instruments`: `q` is one value (given twice it arrives as an array and is refused,
 * E06-D5), trimmed; only spaces means no text. Each filter may repeat and becomes a unique list.
 */
export const InstrumentSearchQuery = z.object({
  q: z
    .string()
    .trim()
    .max(SEARCH_TEXT_MAX)
    .optional()
    .transform((text) => (text === '' ? undefined : text)),
  category: searchFilter(Category),
  labRoomId: searchFilter(z.uuid()),
  hazard: searchFilter(HazardType),
  protectiveEquipment: searchFilter(ProtectiveEquipmentItem),
  hazardLevel: searchFilter(HazardLevel),
});
export type InstrumentSearchQuery = z.infer<typeof InstrumentSearchQuery>;

/** One result row: the live version's name, photo, lab room and hazard level, nothing else. */
export const InstrumentSearchResult = z.object({
  slug: z.string().min(1),
  name: z.string(),
  photoId: z.uuid(),
  labRoom: LabRoom,
  hazardLevel: HazardLevel,
});
export type InstrumentSearchResult = z.infer<typeof InstrumentSearchResult>;

/** `GET /api/instruments` → 200: the published pages that match, alphabetical, all at once. */
export const InstrumentSearchResults = z.object({
  items: z.array(InstrumentSearchResult),
});
export type InstrumentSearchResults = z.infer<typeof InstrumentSearchResults>;
