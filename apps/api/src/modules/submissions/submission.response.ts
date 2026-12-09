import type { LivePage, MySubmissions, Submission, SubmissionSummary } from '@labsafe/shared';
import type { InstrumentRevision } from '../instruments/instrument-revision.entity';
import type { DeletionRequest } from '../instruments/deletion-request.entity';
import type { Instrument } from '../instruments/instrument.entity';
import { type RevisionContentFields, toSafetyPageContent } from '../instruments/revision-content';

/** A revision with its hazard and PPE rows, as `toSubmissionResponse` needs it. */
export type SubmissionFields = RevisionContentFields;

/**
 * The instrument's public address for this revision: only an `APPROVED` revision has one
 * (S04.2 AC10); a pending or rejected revision of a published instrument does not.
 */
function slugOf(
  status: InstrumentRevision['status'],
  instrumentSlug: string | null,
): string | null {
  return status === 'APPROVED' ? instrumentSlug : null;
}

/** The admin's note for the contributor: only a `REJECTED` revision has one (S04.3 AC4). */
function noteOf(status: InstrumentRevision['status'], reviewNote: string | null): string | null {
  return status === 'REJECTED' ? reviewNote : null;
}

/**
 * A stored revision as the shared `Submission`: never the entity, the photo bytes or the
 * submitter's email. Hazards and PPE items are in PRD §4.2 order (the rows have no order).
 * `instrumentSlug` is the instrument's slug, or null.
 */
export function toSubmissionResponse(
  revision: SubmissionFields,
  submitter: { id: string; name: string },
  instrumentSlug: string | null,
): Submission {
  return {
    id: revision.id,
    kind: revision.kind,
    status: revision.status,
    submittedAt: revision.submittedAt.toISOString(),
    updatedAt: revision.updatedAt.toISOString(),
    submittedBy: { id: submitter.id, name: submitter.name },
    content: toSafetyPageContent(revision),
    slug: slugOf(revision.status, instrumentSlug),
    reviewNote: noteOf(revision.status, revision.reviewNote),
  };
}

/**
 * A revision as `listMine` loads it: one query, with its instrument's address and live pointer
 * and the instrument's deletion request, if it has one (S05.4).
 */
export type SummaryFields = Pick<
  InstrumentRevision,
  'id' | 'kind' | 'name' | 'status' | 'submittedAt' | 'reviewNote'
> & {
  instrument: Pick<Instrument, 'id' | 'slug' | 'publishedRevisionId'> & {
    deletionRequest?: Pick<DeletionRequest, 'status' | 'reviewNote'> | null;
  };
};

/**
 * The live row's deletion request (S05.4 AC1, AC5): its status, and the admin's note only when it
 * was rejected; null when the page has none.
 */
function deletionRequestOf(instrument: SummaryFields['instrument']): LivePage['deletionRequest'] {
  const request = instrument.deletionRequest ?? null;
  if (request === null) return null;
  return {
    status: request.status,
    reviewNote: request.status === 'REJECTED' ? request.reviewNote : null,
  };
}

type OpenUpdate = NonNullable<LivePage['openUpdate']>;

/** The open update of each instrument among `revisions`: its `UPDATE` that is pending or rejected. */
function openUpdatesByInstrument(revisions: readonly SummaryFields[]): Map<string, OpenUpdate> {
  const open = new Map<string, OpenUpdate>();
  for (const revision of revisions) {
    if (
      revision.kind === 'UPDATE' &&
      (revision.status === 'PENDING' || revision.status === 'REJECTED')
    ) {
      open.set(revision.instrument.id, { id: revision.id, status: revision.status });
    }
  }
  return open;
}

/**
 * One row of "My submissions", with its kind, the public address of an approved page (S04.2
 * AC10), the note of a rejected one (S04.3 AC4) and, only on the row students see now, the page's
 * open update (S05.1 AC1) and deletion request (S05.4 AC1). `openUpdate` comes from the same rows: every revision of a page is its
 * author's (E05-D3), so the open update is in the author's own list.
 */
export function toSubmissionSummaryResponse(
  revision: SummaryFields,
  openUpdate: OpenUpdate | null,
): SubmissionSummary {
  const isLive = revision.id === revision.instrument.publishedRevisionId;
  return {
    id: revision.id,
    kind: revision.kind,
    name: revision.name,
    status: revision.status,
    submittedAt: revision.submittedAt.toISOString(),
    slug: slugOf(revision.status, revision.instrument.slug),
    reviewNote: noteOf(revision.status, revision.reviewNote),
    livePage: isLive
      ? { openUpdate, deletionRequest: deletionRequestOf(revision.instrument) }
      : null,
  };
}

/** "My submissions" from the rows of one query, in their order (S03.1 AC16, S05.1 AC1). */
export function toMySubmissionsResponse(revisions: readonly SummaryFields[]): MySubmissions {
  const openUpdates = openUpdatesByInstrument(revisions);
  return {
    submissions: revisions.map((revision) =>
      toSubmissionSummaryResponse(revision, openUpdates.get(revision.instrument.id) ?? null),
    ),
  };
}
