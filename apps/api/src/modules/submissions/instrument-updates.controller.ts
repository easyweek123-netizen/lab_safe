import {
  type CurrentUser as CurrentUserResponse,
  InstrumentSlugParam,
  SafetyPageContent,
  type Submission,
} from '@labsafe/shared';
import { Body, Controller, HttpCode, Param, Post } from '@nestjs/common';
import { Contributor, CurrentUser } from '../../common/access';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';
import { SubmissionsService } from './submissions.service';

/** `/api/instruments/:slug/updates` (S05.1 API contract): the author suggests an update. */
@Contributor()
@Controller('instruments')
export class InstrumentUpdatesController {
  constructor(private readonly submissionsService: SubmissionsService) {}

  /**
   * `POST /api/instruments/:slug/updates` → 201 `Submission` (kind `UPDATE`, status `PENDING`).
   * The service allows only the page's author.
   */
  @Post(':slug/updates')
  @HttpCode(201)
  suggest(
    @Param(new ZodValidationPipe(InstrumentSlugParam)) params: InstrumentSlugParam,
    @CurrentUser() user: CurrentUserResponse,
    @Body(new ZodValidationPipe(SafetyPageContent)) content: SafetyPageContent,
  ): Promise<Submission> {
    return this.submissionsService.suggestUpdate(params.slug, user, content);
  }
}
