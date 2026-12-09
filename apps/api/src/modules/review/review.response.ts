import type {
  DeletionRequestReview,
  PublishedSafetyPage,
  ReviewDecision,
  ReviewQueueItem,
  ReviewSubmission,
} from '@labsafe/shared';
import type { DeletionRequest } from '../instruments/deletion-request.entity';
import type { InstrumentRevision } from '../instruments/instrument-revision.entity';
import type { Instrument } from '../instruments/instrument.entity';
import {
  type SafetyPageDisplayFields,
  toSafetyPageDisplay,
} from '../instruments/safety-page-display';
import type { User } from '../users/user.entity';

type Submitter = Pick<User, 'id' | 'name'>;

/** One row of "Pages to review": no content and no email (S04.1 AC1). */
export function toReviewQueueItemResponse(
  revision: Pick<InstrumentRevision, 'id' | 'name' | 'kind' | 'submittedAt'> & {
    submitter: Submitter;
  },
): ReviewQueueItem {
  return {
    id: revision.id,
    name: revision.name,
    kind: revision.kind,
    submittedBy: { id: revision.submitter.id, name: revision.submitter.name },
    submittedAt: revision.submittedAt.toISOString(),
  };
}

/**
 * A pending deletion request as a row of "Pages to review" (S05.4 AC3): the request's id, the
 * live version's name, who requested it and when. No content and no email.
 */
export function toDeletionRequestQueueItemResponse(
  request: Pick<DeletionRequest, 'id' | 'requestedAt'> & { requester: Submitter },
  liveName: string,
): ReviewQueueItem {
  return {
    id: request.id,
    name: liveName,
    kind: 'DELETION_REQUEST',
    submittedBy: { id: request.requester.id, name: request.requester.name },
    submittedAt: request.requestedAt.toISOString(),
  };
}

/**
 * A deletion request for the admin (S05.4 AC4): its state, the requester's id and name, never
 * their email or the review note, and the live page exactly as `PublishedInstrumentsQuery` gives
 * it to the public (I1).
 */
export function toDeletionRequestReviewResponse(
  request: Pick<DeletionRequest, 'id' | 'status' | 'requestedAt'> & { requester: Submitter },
  published: PublishedSafetyPage,
): DeletionRequestReview {
  return {
    id: request.id,
    status: request.status,
    requestedAt: request.requestedAt.toISOString(),
    requestedBy: { id: request.requester.id, name: request.requester.name },
    slug: published.slug,
    page: published.page,
  };
}

/**
 * One revision for the admin's preview (S04.1 AC4): the page as `SafetyPageDisplay`, the
 * submitter's id and name, never their email, and the `version` the admin sends back when
 * approving (S04.2 AC9). `lastApproved` stays null in the preview. `liveSlug` is the
 * instrument's slug for an `UPDATE` and null for a `NEW` page, approved or not (S05.2 AC2, E05-D5).
 */
export function toReviewSubmissionResponse(
  revision: SafetyPageDisplayFields & {
    submitter: Submitter;
    instrument: Pick<Instrument, 'slug'>;
  },
): ReviewSubmission {
  return {
    id: revision.id,
    kind: revision.kind,
    status: revision.status,
    submittedAt: revision.submittedAt.toISOString(),
    submittedBy: { id: revision.submitter.id, name: revision.submitter.name },
    version: revision.version,
    liveSlug: revision.kind === 'UPDATE' ? revision.instrument.slug : null,
    page: toSafetyPageDisplay(revision, null),
  };
}

/** The answer to an approval (S04.2 AC1): the revision and the page's public address. */
export function toApprovalDecisionResponse(revisionId: string, slug: string): ReviewDecision {
  return { id: revisionId, status: 'APPROVED', slug };
}

/**
 * The answer to a rejection (S04.3 AC1, S05.4 AC5): a rejected revision or deletion request has
 * no public address to go to.
 */
export function toRejectionDecisionResponse(revisionId: string): ReviewDecision {
  return { id: revisionId, status: 'REJECTED', slug: null };
}
