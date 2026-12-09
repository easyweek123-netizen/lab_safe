import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DeletionRequest } from '../instruments/deletion-request.entity';
import { InstrumentRevision } from '../instruments/instrument-revision.entity';
import { Instrument } from '../instruments/instrument.entity';
import { RevisionHazard } from '../instruments/revision-hazard.entity';
import { RevisionProtectiveEquipment } from '../instruments/revision-protective-equipment.entity';
import { LabRoom } from '../meta/lab-room.entity';
import { PhotosModule } from '../photos/photos.module';
import { DeletionRequestsController } from './deletion-requests.controller';
import { DeletionRequestsService } from './deletion-requests.service';
import { InstrumentUpdatesController } from './instrument-updates.controller';
import { SubmissionsController } from './submissions.controller';
import { SubmissionsService } from './submissions.service';

/**
 * Submitting a safety page, listing one's own submissions (S03.1) and suggesting an update of
 * one's own published page (S05.1) and requesting its deletion (S05.4). Registers the instrument
 * entities of BE-02 and `DeletionRequest` (S05.4); `LabRoom` is listed too because the service checks the room inside its
 * transaction. `PhotosService` decides whether the photo is the caller's own upload.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      Instrument,
      InstrumentRevision,
      RevisionHazard,
      RevisionProtectiveEquipment,
      DeletionRequest,
      LabRoom,
    ]),
    PhotosModule,
  ],
  controllers: [SubmissionsController, InstrumentUpdatesController, DeletionRequestsController],
  providers: [SubmissionsService, DeletionRequestsService],
})
export class SubmissionsModule {}
