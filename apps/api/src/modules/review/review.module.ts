import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DeletionRequest } from '../instruments/deletion-request.entity';
import { InstrumentRevision } from '../instruments/instrument-revision.entity';
import { Instrument } from '../instruments/instrument.entity';
import { InstrumentsModule } from '../instruments/instruments.module';
import { Photo } from '../photos/photo.entity';
import { AdminDeletionRequestsController } from './admin-deletion-requests.controller';
import { AdminInstrumentsController } from './admin-instruments.controller';
import { AdminReviewController } from './admin-review.controller';
import { DeletionRequestsReviewService } from './deletion-requests-review.service';
import { InstrumentDeletionService } from './instrument-deletion.service';
import { ReviewService } from './review.service';

/**
 * The admin's review of submitted pages: the queue and the preview (S04.1), approving (S04.2),
 * rejecting (S04.3), deleting a published page (S05.3), and deletion requests (S05.4). Imports
 * `InstrumentsModule` for `PublishedInstrumentsQuery`, the live page of a request (I1).
 */
@Module({
  imports: [
    InstrumentsModule,
    TypeOrmModule.forFeature([InstrumentRevision, Instrument, Photo, DeletionRequest]),
  ],
  controllers: [AdminReviewController, AdminInstrumentsController, AdminDeletionRequestsController],
  providers: [ReviewService, InstrumentDeletionService, DeletionRequestsReviewService],
})
export class ReviewModule {}
