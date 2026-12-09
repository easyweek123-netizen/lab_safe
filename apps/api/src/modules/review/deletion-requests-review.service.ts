import type { DeletionRequestReview, ReviewDecision } from '@labsafe/shared';
import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import { AppException } from '../../common/app.exception';
import { DeletionRequest } from '../instruments/deletion-request.entity';
import { PublishedInstrumentsQuery } from '../instruments/published-instruments.query';
import { toDeletionRequestReviewResponse, toRejectionDecisionResponse } from './review.response';

function notFound(): AppException {
  return new AppException(404, 'NOT_FOUND', 'Not found.');
}

/**
 * The admin's side of deletion requests (S05.4 AC4, AC5): reading one with the live page and
 * rejecting it. Deleting the page is `InstrumentDeletionService.delete` (S05.3); the request goes
 * with its instrument (`ON DELETE CASCADE`, E05-D4).
 */
@Injectable()
export class DeletionRequestsReviewService {
  private readonly logger = new Logger(DeletionRequestsReviewService.name);

  constructor(
    @InjectRepository(DeletionRequest)
    private readonly requests: Repository<DeletionRequest>,
    private readonly publishedInstruments: PublishedInstrumentsQuery,
  ) {}

  /**
   * Request `id` of any status with the requester's id and name and its instrument's slug, then
   * the live page through `PublishedInstrumentsQuery.findBySlug`, exactly as the public sees it
   * (S05.4 AC4, I1). An unknown id, or a page no longer published, is 404 `NOT_FOUND` (AC8).
   */
  async read(id: string): Promise<DeletionRequestReview> {
    const found = await this.requests
      .createQueryBuilder('request')
      .select(['request.id', 'request.status', 'request.requestedAt'])
      .innerJoin('request.requester', 'requester')
      .addSelect(['requester.id', 'requester.name'])
      .innerJoin('request.instrument', 'instrument')
      .addSelect(['instrument.id', 'instrument.slug'])
      .where('request.id = :id', { id })
      .getOne();
    if (found === null || found.instrument.slug === null) {
      throw notFound();
    }
    const published = await this.publishedInstruments.findBySlug(found.instrument.slug);
    return toDeletionRequestReviewResponse(found, published);
  }

  /**
   * Rejects pending request `id` with `note` (trimmed by `RejectSubmissionRequest`) in one
   * conditional `UPDATE … WHERE id AND status = 'PENDING' RETURNING id` (S05.4 AC5, pattern
   * `ReviewService.reject`), so of two decisions at once only one wins. No row: an unknown id is
   * 404 `NOT_FOUND`, any other is 409 `ALREADY_REVIEWED`. The page is never touched. Logs ids
   * only, never the note.
   */
  async reject(id: string, note: string, adminId: string): Promise<ReviewDecision> {
    const result = await this.requests
      .createQueryBuilder()
      .update(DeletionRequest)
      .set({ status: 'REJECTED', reviewNote: note, reviewedBy: adminId, reviewedAt: new Date() })
      .where('id = :id AND status = :pending', { id, pending: 'PENDING' })
      .returning('id')
      .execute();
    const rows = result.raw as Array<{ id: string }>;
    if (rows.length === 0) {
      if (!(await this.requests.existsBy({ id }))) {
        throw notFound();
      }
      throw new AppException(409, 'ALREADY_REVIEWED', 'This request has already been reviewed.');
    }
    this.logger.log(`Deletion request ${id} rejected by account ${adminId}.`);
    return toRejectionDecisionResponse(id);
  }
}
