import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LabRoom } from '../meta/lab-room.entity';
import { InstrumentRevision } from './instrument-revision.entity';
import { Instrument } from './instrument.entity';
import { InstrumentsController } from './instruments.controller';
import { PublishedInstrumentsQuery } from './published-instruments.query';

/**
 * Public reading of published pages (S04.2, design doc I1). Exports `PublishedInstrumentsQuery`
 * for `PhotosService`, which serves a published page's photo to anyone (E04-D7). Imports no
 * feature module, so `PhotosModule` can import it without a cycle. `LabRoom` is registered here
 * only so search can check room ids (S06.2); no MetaModule import.
 */
@Module({
  imports: [TypeOrmModule.forFeature([Instrument, InstrumentRevision, LabRoom])],
  controllers: [InstrumentsController],
  providers: [PublishedInstrumentsQuery],
  exports: [PublishedInstrumentsQuery],
})
export class InstrumentsModule {}
