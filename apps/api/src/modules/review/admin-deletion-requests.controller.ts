import {
  type CurrentUser as CurrentUserResponse,
  DeletionRequestIdParam,
  type DeletionRequestReview,
  RejectSubmissionRequest,
  type ReviewDecision,
} from '@labsafe/shared';
import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { Admin, CurrentUser } from '../../common/access';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';
import { DeletionRequestsReviewService } from './deletion-requests-review.service';

/**
 * `/api/admin/deletion-requests/:id` and its reject route (S05.4 API contract). `@Admin()` on the
 * class: anonymous 401, every other account 403, also the request's author (AC8).
 */
@Admin()
@Controller('admin/deletion-requests')
export class AdminDeletionRequestsController {
  constructor(private readonly deletionRequestsReviewService: DeletionRequestsReviewService) {}

  /** `GET /api/admin/deletion-requests/:id` → 200 `DeletionRequestReview` (any status). */
  @Get(':id')
  read(
    @Param(new ZodValidationPipe(DeletionRequestIdParam)) params: DeletionRequestIdParam,
  ): Promise<DeletionRequestReview> {
    return this.deletionRequestsReviewService.read(params.id);
  }

  /**
   * `POST /api/admin/deletion-requests/:id/reject` → 200 `ReviewDecision`: rejects a pending
   * request with the trimmed note for its author; the page stays public (S05.4 AC5).
   */
  @Post(':id/reject')
  @HttpCode(200)
  reject(
    @Param(new ZodValidationPipe(DeletionRequestIdParam)) params: DeletionRequestIdParam,
    @Body(new ZodValidationPipe(RejectSubmissionRequest)) body: RejectSubmissionRequest,
    @CurrentUser() admin: CurrentUserResponse,
  ): Promise<ReviewDecision> {
    return this.deletionRequestsReviewService.reject(params.id, body.note, admin.id);
  }
}
