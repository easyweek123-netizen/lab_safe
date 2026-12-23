import type { HazardLevel, InstrumentSearchResult } from '@labsafe/shared';

/** The five columns `PublishedInstrumentsQuery.search` selects for one published page. */
export interface InstrumentSearchRow {
  slug: string;
  name: string;
  photoId: string;
  labRoomId: string;
  labRoomCode: string;
  labRoomName: string;
  hazardLevel: HazardLevel;
}

/** One result row (S06.1 AC1): no author, approver, note, version or date. */
export function toInstrumentSearchResult(row: InstrumentSearchRow): InstrumentSearchResult {
  return {
    slug: row.slug,
    name: row.name,
    photoId: row.photoId,
    labRoom: { id: row.labRoomId, code: row.labRoomCode, name: row.labRoomName },
    hazardLevel: row.hazardLevel,
  };
}
