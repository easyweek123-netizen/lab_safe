import type {
  InstrumentSearchQuery,
  InstrumentSearchResults,
  PublishedSafetyPage,
} from '@labsafe/shared';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, type Repository } from 'typeorm';
import { AppException } from '../../common/app.exception';
import { LabRoom } from '../meta/lab-room.entity';
import {
  type InstrumentSearchRow,
  toInstrumentSearchResult,
} from './instrument-search-result.response';
import { InstrumentRevision } from './instrument-revision.entity';
import { Instrument } from './instrument.entity';
import { likePattern } from './like-pattern';
import { toPublishedSafetyPageResponse } from './published-safety-page.response';

/**
 * The only public read of page content (design doc I1): what an instrument's
 * `published_revision_id` points to, and nothing else. Also answers whether a photo is public
 * (I11, E04-D7). E05 adds `deleted_at IS NULL` here.
 */
@Injectable()
export class PublishedInstrumentsQuery {
  constructor(
    @InjectRepository(InstrumentRevision)
    private readonly revisions: Repository<InstrumentRevision>,
    @InjectRepository(Instrument)
    private readonly instruments: Repository<Instrument>,
    @InjectRepository(LabRoom)
    private readonly labRooms: Repository<LabRoom>,
  ) {}

  /**
   * Every published page matching the optional text and filters (S06.1, S06.2, E06-D1), in one
   * query: from `instruments` through `published_revision_id` only, so a pending or rejected
   * version never matches or shows. Takes no caller: everyone gets the same answer. No limit
   * (E06 design "Data models"). Unknown lab room ids are refused before searching (open question F).
   */
  async search(query: InstrumentSearchQuery): Promise<InstrumentSearchResults> {
    if (query.labRoomId !== undefined) {
      const found = await this.labRooms.countBy({ id: In(query.labRoomId) });
      if (found !== query.labRoomId.length) {
        throw new AppException(400, 'VALIDATION_FAILED', 'Some fields are missing or invalid.', [
          { path: 'labRoomId', message: 'Choose a lab room' },
        ]);
      }
    }

    const builder = this.instruments
      .createQueryBuilder('instrument')
      .innerJoin(
        InstrumentRevision,
        'revision',
        'revision.id = instrument.published_revision_id AND revision.instrument_id = instrument.id',
      )
      .innerJoin(LabRoom, 'labRoom', 'labRoom.id = revision.lab_room_id')
      .select('instrument.slug', 'slug')
      .addSelect('revision.name', 'name')
      .addSelect('revision.photo_id', 'photoId')
      .addSelect('labRoom.id', 'labRoomId')
      .addSelect('labRoom.code', 'labRoomCode')
      .addSelect('labRoom.name', 'labRoomName')
      .addSelect('revision.hazard_level', 'hazardLevel')
      .where('revision.status = :status', { status: 'APPROVED' });
    if (query.q !== undefined) {
      builder.andWhere(
        `(revision.name ILIKE :pattern ESCAPE '\\' OR revision.manufacturer ILIKE :pattern ESCAPE '\\' OR revision.model ILIKE :pattern ESCAPE '\\')`,
        { pattern: likePattern(query.q) },
      );
    }
    if (query.category !== undefined) {
      builder.andWhere('revision.category IN (:...categories)', { categories: query.category });
    }
    if (query.labRoomId !== undefined) {
      builder.andWhere('revision.lab_room_id IN (:...labRoomIds)', {
        labRoomIds: query.labRoomId,
      });
    }
    if (query.hazardLevel !== undefined) {
      builder.andWhere('revision.hazard_level IN (:...hazardLevels)', {
        hazardLevels: query.hazardLevel,
      });
    }
    if (query.hazard !== undefined) {
      builder.andWhere(
        `EXISTS (SELECT 1 FROM revision_hazards hazard WHERE hazard.revision_id = revision.id AND hazard.hazard_type IN (:...hazards))`,
        { hazards: query.hazard },
      );
    }
    if (query.protectiveEquipment !== undefined) {
      builder.andWhere(
        `EXISTS (SELECT 1 FROM revision_protective_equipment ppe WHERE ppe.revision_id = revision.id AND ppe.equipment_item IN (:...ppeItems))`,
        { ppeItems: query.protectiveEquipment },
      );
    }
    const rows = await builder
      .orderBy('lower(revision.name)')
      .addOrderBy('instrument.slug')
      .getRawMany<InstrumentSearchRow>();
    return { items: rows.map(toInstrumentSearchResult) };
  }

  /**
   * The published page at `slug`, in one query: the instrument by its unique slug, joined
   * through `published_revision_id` with the hazard and PPE rows, the lab room and the
   * approver's name. Anything else, also a page that is only pending, is 404 `NOT_FOUND`.
   */
  async findBySlug(slug: string): Promise<PublishedSafetyPage> {
    const revision = await this.revisions
      .createQueryBuilder('revision')
      .innerJoin(
        Instrument,
        'instrument',
        'instrument.id = revision.instrument_id AND instrument.published_revision_id = revision.id',
      )
      .leftJoinAndSelect('revision.hazards', 'hazard')
      .leftJoinAndSelect('revision.protectiveEquipment', 'ppe')
      .innerJoinAndSelect('revision.labRoom', 'labRoom')
      .innerJoin('revision.reviewer', 'reviewer')
      .addSelect(['reviewer.id', 'reviewer.name'])
      .where('instrument.slug = :slug', { slug })
      .andWhere('revision.status = :status', { status: 'APPROVED' })
      .getOne();
    if (revision === null || revision.reviewedAt === null || revision.reviewer === null) {
      throw new AppException(404, 'NOT_FOUND', 'Not found.');
    }
    return toPublishedSafetyPageResponse(slug, {
      ...revision,
      reviewedAt: revision.reviewedAt,
      reviewer: revision.reviewer,
    });
  }

  /**
   * Whether `photoId` is the photo of a revision some instrument publishes (E04-D7). A replaced,
   * pending or never submitted photo is not. Uses the `photo_id` index, then the instrument's key.
   */
  async isPublishedPhoto(photoId: string): Promise<boolean> {
    return this.revisions
      .createQueryBuilder('revision')
      .innerJoin(
        Instrument,
        'instrument',
        'instrument.id = revision.instrument_id AND instrument.published_revision_id = revision.id',
      )
      .where('revision.photo_id = :photoId', { photoId })
      .andWhere('revision.status = :status', { status: 'APPROVED' })
      .getExists();
  }
}
