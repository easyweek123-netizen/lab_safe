import { z } from 'zod';
import { PublishedSafetyPage, SafetyPageDisplay } from './instruments';
import { DeletionRequestStatus, RevisionKind, RevisionStatus } from './submissions';

// The admin's review (S04.1 API contract). No email anywhere: the submitter is `{ id, name }`.

export const ReviewSubmitter = z.object({
  id: z.uuid(),
  name: z.string(),
});
export type ReviewSubmitter = z.infer<typeof ReviewSubmitter>;

/** What a row of "Pages to review" is: a new page, an update, or a deletion request (S05.4 AC3). */
export const REVIEW_ITEM_KINDS = ['NEW', 'UPDATE', 'DELETION_REQUEST'] as const;
export const ReviewItemKind = z.enum(REVIEW_ITEM_KINDS);
export type ReviewItemKind = z.infer<typeof ReviewItemKind>;

/**
 * One row of "Pages to review"; holds no page content. For a `DELETION_REQUEST`, `id` is the
 * request's, `name` the live version's, and `submittedBy` and `submittedAt` who requested it and
 * when (S05.4 AC3).
 */
export const ReviewQueueItem = z.object({
  id: z.uuid(),
  name: z.string(),
  kind: ReviewItemKind,
  submittedBy: ReviewSubmitter,
  /** ISO 8601 date-time in UTC. */
  submittedAt: z.iso.datetime(),
});
export type ReviewQueueItem = z.infer<typeof ReviewQueueItem>;

/** `GET /api/admin/review-queue`: every pending revision and deletion request, oldest first. */
export const ReviewQueue = z.object({
  items: z.array(ReviewQueueItem),
});
export type ReviewQueue = z.infer<typeof ReviewQueue>;

/** `GET /api/admin/submissions/:id`: one revision of any status, as the public page shows it. */
export const ReviewSubmission = z.object({
  id: z.uuid(),
  kind: RevisionKind,
  status: RevisionStatus,
  submittedAt: z.iso.datetime(),
  submittedBy: ReviewSubmitter,
  /** The revision's version; the admin sends it back when deciding (S04.2 AC9, C14). */
  version: z.int().min(1),
  /** The instrument's public address for an `UPDATE`, so the live version can be shown next to it; null for a `NEW` page (S05.2 AC2, E05-D5). */
  liveSlug: z.string().min(1).nullable(),
  page: SafetyPageDisplay,
});
export type ReviewSubmission = z.infer<typeof ReviewSubmission>;

/** Body of `POST /api/admin/submissions/:id/approve`: the version the admin reviewed. */
export const ApproveSubmissionRequest = z.object({
  version: z.int().min(1),
});
export type ApproveSubmissionRequest = z.infer<typeof ApproveSubmissionRequest>;

/** The answer to an admin's decision; `slug` is the public address of an approved page. */
export const ReviewDecision = z.object({
  id: z.uuid(),
  status: z.enum(['APPROVED', 'REJECTED']),
  slug: z.string().min(1).nullable(),
});
export type ReviewDecision = z.infer<typeof ReviewDecision>;

/** The longest note an admin may write when rejecting a page (S04.3 AC2). */
export const REVIEW_NOTE_MAX = 1000;
const NOTE_MISSING = 'Enter a note for the contributor';

/** Body of `POST /api/admin/submissions/:id/reject`: what the contributor must fix (S04.3). */
export const RejectSubmissionRequest = z.object({
  note: z
    .string({ error: NOTE_MISSING })
    .trim()
    .min(1, { error: NOTE_MISSING })
    .max(REVIEW_NOTE_MAX, { error: `The note must be at most ${REVIEW_NOTE_MAX} characters` }),
});
export type RejectSubmissionRequest = z.infer<typeof RejectSubmissionRequest>;

/** `:id` of `GET /api/admin/deletion-requests/:id` and its `/reject` (S05.4 API contract). */
export const DeletionRequestIdParam = z.object({
  id: z.uuid(),
});
export type DeletionRequestIdParam = z.infer<typeof DeletionRequestIdParam>;

/**
 * `GET /api/admin/deletion-requests/:id` (S05.4 AC4): the request and the live page exactly as
 * the public sees it, with its "Last approved" line. No email of the requester.
 */
export const DeletionRequestReview = z.object({
  id: z.uuid(),
  status: DeletionRequestStatus,
  /** ISO 8601 date-time in UTC. */
  requestedAt: z.iso.datetime(),
  requestedBy: ReviewSubmitter,
  slug: z.string().min(1),
  page: PublishedSafetyPage.shape.page,
});
export type DeletionRequestReview = z.infer<typeof DeletionRequestReview>;
