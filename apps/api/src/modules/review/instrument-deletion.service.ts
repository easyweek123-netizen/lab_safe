import type { DeletedInstrument } from '@labsafe/shared';
import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AppException } from '../../common/app.exception';
import { InstrumentRevision } from '../instruments/instrument-revision.entity';
import { Instrument } from '../instruments/instrument.entity';
import { Photo } from '../photos/photo.entity';
import { toDeletedInstrumentResponse } from './deleted-instrument.response';

/** An admin deletes a published page with everything that belongs to it (S05.3, E05-D1). */
@Injectable()
export class InstrumentDeletionService {
  private readonly logger = new Logger(InstrumentDeletionService.name);

  constructor(private readonly dataSource: DataSource) {}

  /**
   * Deletes the published page at `slug` in one transaction (S05.3 AC3, E05-D1): the instrument,
   * every revision of it of any status (their hazard and PPE rows cascade) and the photos those
   * revisions showed that no remaining revision shows. Answers the slug and the live version's
   * name. A slug no instrument has (unknown, never published, already deleted) is 404 `NOT_FOUND`.
   *
   * Lock order E05-D6, the same as approve: the instrument's revisions `FOR UPDATE` ordered by id,
   * then the instrument. A concurrent approve, `PUT` or reject either finishes first or finds its
   * row gone (404); a suggestion holding the instrument lock commits first, and its revision is
   * deleted too, because the revisions and photos to remove are read only after the instrument
   * lock.
   */
  async delete(slug: string, adminId: string): Promise<DeletedInstrument> {
    return this.dataSource.transaction(async (manager) => {
      const instruments = manager.getRepository(Instrument);
      const found = await instruments.findOne({ select: { id: true }, where: { slug } });
      if (found === null) {
        throw notFound();
      }

      const revisions = manager.getRepository(InstrumentRevision);
      await revisions
        .createQueryBuilder('revision')
        .select('revision.id')
        .where('revision.instrument_id = :id', { id: found.id })
        .orderBy('revision.id', 'ASC')
        .setLock('pessimistic_write')
        .getMany();

      const instrument = await instruments.findOne({
        select: { id: true, slug: true, publishedRevisionId: true },
        where: { id: found.id },
        lock: { mode: 'pessimistic_write' },
      });
      if (
        instrument === null ||
        instrument.slug === null ||
        instrument.publishedRevisionId === null
      ) {
        throw notFound();
      }
      const live = await revisions.findOne({
        select: { id: true, name: true },
        where: { id: instrument.publishedRevisionId },
      });
      if (live === null) {
        throw notFound();
      }

      await instruments.update({ id: instrument.id }, { slug: null, publishedRevisionId: null });
      const deleted = await revisions
        .createQueryBuilder()
        .delete()
        .from(InstrumentRevision)
        .where('instrument_id = :id', { id: instrument.id })
        .returning('photo_id')
        .execute();
      const photoIds = [
        ...new Set((deleted.raw as Array<{ photo_id: string }>).map((row) => row.photo_id)),
      ];
      await instruments.delete({ id: instrument.id });
      if (photoIds.length > 0) {
        await manager
          .getRepository(Photo)
          .createQueryBuilder()
          .delete()
          .from(Photo)
          .where('id = ANY(:photoIds::uuid[])', { photoIds })
          .andWhere(
            'NOT EXISTS (SELECT 1 FROM instrument_revisions revision WHERE revision.photo_id = photos.id)',
          )
          .execute();
      }

      this.logger.log(`Instrument ${instrument.id} deleted by account ${adminId}.`);
      return toDeletedInstrumentResponse(instrument.slug, live.name);
    });
  }
}

/** The one answer to a page that is not published (anymore). */
function notFound(): AppException {
  return new AppException(404, 'NOT_FOUND', 'Not found.');
}
