import {
  type CurrentUser as CurrentUserResponse,
  type DeletedInstrument,
  InstrumentSlugParam,
} from '@labsafe/shared';
import { Controller, Delete, HttpCode, Param } from '@nestjs/common';
import { Admin, CurrentUser } from '../../common/access';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';
import { InstrumentDeletionService } from './instrument-deletion.service';

/**
 * `/api/admin/instruments/:slug` (S05.3 API contract). `@Admin()` on the class: anonymous 401,
 * every other account 403, also the page's contributor author.
 */
@Admin()
@Controller('admin/instruments')
export class AdminInstrumentsController {
  constructor(private readonly instrumentDeletionService: InstrumentDeletionService) {}

  /** `DELETE /api/admin/instruments/:slug` → 200 `DeletedInstrument`. */
  @Delete(':slug')
  @HttpCode(200)
  delete(
    @Param(new ZodValidationPipe(InstrumentSlugParam)) params: InstrumentSlugParam,
    @CurrentUser() admin: CurrentUserResponse,
  ): Promise<DeletedInstrument> {
    return this.instrumentDeletionService.delete(params.slug, admin.id);
  }
}
