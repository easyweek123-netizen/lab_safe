import { z } from 'zod';
import { SafetyPageContent } from './safety-page';

// Submissions (S03.1 API contract, E03 design "Endpoints"). The database CHECKs on the
// revision kind and status are built from these constants (design doc I5).

export const REVISION_KINDS = ['NEW', 'UPDATE'] as const;
export const RevisionKind = z.enum(REVISION_KINDS);
export type RevisionKind = z.infer<typeof RevisionKind>;

export const REVISION_STATUSES = ['PENDING', 'APPROVED', 'REJECTED'] as const;
export const RevisionStatus = z.enum(REVISION_STATUSES);
export type RevisionStatus = z.infer<typeof RevisionStatus>;

/** One submitted page; `content` parses with the same schema the form uses (E03-D2). */
export const Submission = z.object({
  id: z.uuid(),
  kind: RevisionKind,
  status: RevisionStatus,
  /** ISO 8601 date-times in UTC. */
  submittedAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  submittedBy: z.object({
    id: z.uuid(),
    name: z.string(),
  }),
  content: SafetyPageContent,
  /** The public address, set only for an approved page (S04.2 AC10). */
  slug: z.string().min(1).nullable(),
  /** The admin's note, set only for a rejected page (S04.3 AC4). */
  reviewNote: z.string().nullable(),
});
export type Submission = z.infer<typeof Submission>;

/**
 * A deletion request's state (S05.4 API contract, E05-D4). The database CHECK on
 * `deletion_requests.status` is built from this constant (design doc I5). A deleted page has no
 * request left, so there is no `APPROVED`.
 */
export const DELETION_REQUEST_STATUSES = ['PENDING', 'REJECTED'] as const;
export const DeletionRequestStatus = z.enum(DELETION_REQUEST_STATUSES);
export type DeletionRequestStatus = z.infer<typeof DeletionRequestStatus>;

/** `POST /api/instruments/:slug/deletion-request` → 201 (S05.4 AC1). */
export const DeletionRequest = z.object({
  id: z.uuid(),
  status: DeletionRequestStatus,
  /** ISO 8601 date-time in UTC. */
  requestedAt: z.iso.datetime(),
});
export type DeletionRequest = z.infer<typeof DeletionRequest>;

/**
 * The page a live row of "My submissions" shows (S05.1 API contract, E05-D3): its one open
 * update, pending or rejected (E05-D2), or null, and its deletion request (S05.4).
 */
export const LivePage = z.object({
  openUpdate: z
    .object({
      id: z.uuid(),
      status: z.enum(['PENDING', 'REJECTED']),
    })
    .nullable(),
  /**
   * The page's deletion request, or null (S05.4 AC1); `reviewNote` is the admin's note, set only
   * when the request was rejected (S05.4 AC5).
   */
  deletionRequest: z
    .object({
      status: DeletionRequestStatus,
      reviewNote: z.string().nullable(),
    })
    .nullable(),
});
export type LivePage = z.infer<typeof LivePage>;

/** One row of "My submissions". */
export const SubmissionSummary = z.object({
  id: z.uuid(),
  /** `NEW` for a first version, `UPDATE` for a suggested update (S05.1 AC1). */
  kind: RevisionKind,
  name: z.string(),
  status: RevisionStatus,
  submittedAt: z.iso.datetime(),
  /** The public address, set only for an approved page (S04.2 AC10). */
  slug: z.string().min(1).nullable(),
  /** The admin's note, set only for a rejected page (S04.3 AC4). */
  reviewNote: z.string().nullable(),
  /** Set only on the row of the revision students see now (S05.1 AC1); null on every other. */
  livePage: LivePage.nullable(),
});
export type SubmissionSummary = z.infer<typeof SubmissionSummary>;

/** `GET /api/submissions/mine`: the caller's own submissions, newest first. */
export const MySubmissions = z.object({
  submissions: z.array(SubmissionSummary),
});
export type MySubmissions = z.infer<typeof MySubmissions>;

/** `:id` of `GET` and `PUT /api/submissions/:id` (S03.2 API contract). */
export const SubmissionIdParam = z.object({
  id: z.uuid(),
});
export type SubmissionIdParam = z.infer<typeof SubmissionIdParam>;
