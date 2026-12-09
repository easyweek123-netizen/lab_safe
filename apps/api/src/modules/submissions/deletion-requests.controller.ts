import {
  type CurrentUser as CurrentUserResponse,
  type DeletionRequest,
  InstrumentSlugParam,
} from '@labsafe/shared';
import { Controller, HttpCode, Param, Post } from '@nestjs/common';
import { Contributor, CurrentUser } from '../../common/access';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';
import { DeletionRequestsService } from './deletion-requests.service';

/** `/api/instruments/:slug/deletion-request` (S05.4 API contract): the author asks for deletion. */
@Contributor()
@Controller('instruments')
export class DeletionRequestsController {
  constructor(private readonly deletionRequestsService: DeletionRequestsService) {}

  /**
   * `POST /api/instruments/:slug/deletion-request` → 201 `DeletionRequest` (status `PENDING`).
   * No body. The service allows only the page's author with role contributor.
   */
  @Post(':slug/deletion-request')
  @HttpCode(201)
  request(
    @Param(new ZodValidationPipe(InstrumentSlugParam)) params: InstrumentSlugParam,
    @CurrentUser() user: CurrentUserResponse,
  ): Promise<DeletionRequest> {
    return this.deletionRequestsService.request(params.slug, user);
  }
}
