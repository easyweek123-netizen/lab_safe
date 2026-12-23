import {
  InstrumentSearchQuery,
  type InstrumentSearchResults,
  InstrumentSlugParam,
  type PublishedSafetyPage,
} from '@labsafe/shared';
import { Controller, Get, Param, Query } from '@nestjs/common';
import { Public } from '../../common/access';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';
import { PublishedInstrumentsQuery } from './published-instruments.query';

/**
 * `GET /api/instruments` (S06.1 API contract): search the published pages, and
 * `GET /api/instruments/:slug` (S04.2): a published page. Both for anyone, the same answer.
 */
@Public()
@Controller('instruments')
export class InstrumentsController {
  constructor(private readonly publishedInstruments: PublishedInstrumentsQuery) {}

  /** → 200 `InstrumentSearchResults`, alphabetical; a bad `q` or filter is 400 `VALIDATION_FAILED`. */
  @Get()
  search(
    @Query(new ZodValidationPipe(InstrumentSearchQuery)) query: InstrumentSearchQuery,
  ): Promise<InstrumentSearchResults> {
    return this.publishedInstruments.search(query);
  }

  /** → 200 `PublishedSafetyPage`; an unknown or unpublished slug is 404 `NOT_FOUND`. */
  @Get(':slug')
  read(
    @Param(new ZodValidationPipe(InstrumentSlugParam)) params: InstrumentSlugParam,
  ): Promise<PublishedSafetyPage> {
    return this.publishedInstruments.findBySlug(params.slug);
  }
}
