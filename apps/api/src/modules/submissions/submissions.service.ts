import type {
  CurrentUser,
  FieldError,
  MySubmissions,
  SafetyPageContent,
  Submission,
} from '@labsafe/shared';
import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, type EntityManager, In, QueryFailedError, type Repository } from 'typeorm';
import { AppException } from '../../common/app.exception';
import { DeletionRequest } from '../instruments/deletion-request.entity';
import { InstrumentRevision } from '../instruments/instrument-revision.entity';
import { Instrument } from '../instruments/instrument.entity';
import { RevisionHazard } from '../instruments/revision-hazard.entity';
import { RevisionProtectiveEquipment } from '../instruments/revision-protective-equipment.entity';
import { LabRoom } from '../meta/lab-room.entity';
import { PhotosService } from '../photos/photos.service';
import {
  type SubmissionFields,
  toSubmissionResponse,
  toMySubmissionsResponse,
} from './submission.response';

/** The same messages as the shared schema's for these fields (S03.1 API contract). */
const LAB_ROOM_MESSAGE = 'Choose a lab room';
const PHOTO_MESSAGE = 'Upload a photo';

/** S05.1 AC6, AC7. */
const NOT_AUTHOR_MESSAGE = "Only the page's author can suggest an update.";
const UPDATE_PENDING_MESSAGE = 'An update is awaiting review.';
const UPDATE_REJECTED_MESSAGE = 'An update of this page was rejected. Fix it from My submissions.';

/** The partial unique index of E05-D2: at most one open update per instrument. */
const ONE_OPEN_UPDATE_INDEX = 'instrument_revisions_one_open_update_idx';

/** True if `error` is the one-open-update index refusing a second open update (S05.1 AC6). */
export function isOpenUpdateTaken(error: unknown): boolean {
  if (!(error instanceof QueryFailedError)) return false;
  const driverError = error.driverError as { code?: unknown; constraint?: unknown };
  return driverError.code === '23505' && driverError.constraint === ONE_OPEN_UPDATE_INDEX;
}

/**
 * Submitted safety pages (tables `instruments`, `instrument_revisions`, `revision_hazards`,
 * `revision_protective_equipment`; E03 design "Data" and "Flows").
 */
@Injectable()
export class SubmissionsService {
  private readonly logger = new Logger(SubmissionsService.name);

  constructor(
    @InjectRepository(InstrumentRevision)
    private readonly revisions: Repository<InstrumentRevision>,
    private readonly photosService: PhotosService,
    private readonly dataSource: DataSource,
  ) {}

  /**
   * Stores a parsed page of `user` as a new instrument with one `NEW`, `PENDING` revision and its
   * hazard and PPE rows, all in one transaction (S03.1 AC8). An unknown lab room or a photo that
   * is not the caller's own upload is 400 `VALIDATION_FAILED` naming both at once (AC13), and
   * nothing is written. Every column comes from the parsed body or from here, never from other
   * request keys.
   */
  async submitNew(user: CurrentUser, content: SafetyPageContent): Promise<Submission> {
    return this.dataSource.transaction(async (manager) => {
      await this.checkReferences(manager, user.id, content);

      const instruments = manager.getRepository(Instrument);
      const instrument = await instruments.save(instruments.create({ createdBy: user.id }));

      const revisions = manager.getRepository(InstrumentRevision);
      const revision = await revisions.save(
        revisions.create({
          instrumentId: instrument.id,
          kind: 'NEW',
          status: 'PENDING',
          submittedBy: user.id,
          submittedAt: new Date(),
          ...contentColumns(content),
        }),
      );
      const { hazards, protectiveEquipment } = await this.insertChildRows(
        manager,
        revision.id,
        content,
      );

      this.logger.log(`Revision ${revision.id} of new instrument ${instrument.id} submitted.`);
      return toSubmissionResponse({ ...revision, hazards, protectiveEquipment }, user, null);
    });
  }

  /**
   * Stores a parsed page of `user` as a new `UPDATE`, `PENDING` revision of the published
   * instrument `slug`, with its hazard and PPE rows (S05.1 AC3). One transaction locks the
   * instrument found by `slug` (`FOR UPDATE`; none, so also an unpublished page, is 404 AC7).
   * Only its author may suggest, otherwise 403 `FORBIDDEN` (AC7). An `UPDATE` revision that is
   * still `PENDING` or `REJECTED` is 409 `UPDATE_IN_PROGRESS` (AC6, R6); the lock makes two at
   * once wait for each other, and the index of E05-D2 is the backstop, mapped to the same 409.
   * Then S03.1's room and photo checks (AC4). The instrument's `slug` and live pointer are never
   * written here.
   */
  async suggestUpdate(
    slug: string,
    user: CurrentUser,
    content: SafetyPageContent,
  ): Promise<Submission> {
    try {
      return await this.dataSource.transaction(async (manager) => {
        const instrument = await manager.getRepository(Instrument).findOne({
          select: { id: true, slug: true, createdBy: true },
          where: { slug },
          lock: { mode: 'pessimistic_write' },
        });
        if (instrument === null) {
          throw notFound();
        }
        if (instrument.createdBy !== user.id) {
          throw new AppException(403, 'FORBIDDEN', NOT_AUTHOR_MESSAGE);
        }

        const revisions = manager.getRepository(InstrumentRevision);
        const open = await revisions.findOne({
          select: { id: true, status: true },
          where: {
            instrumentId: instrument.id,
            kind: 'UPDATE',
            status: In(['PENDING', 'REJECTED']),
          },
        });
        if (open !== null) {
          throw updateInProgress(
            open.status === 'REJECTED' ? UPDATE_REJECTED_MESSAGE : UPDATE_PENDING_MESSAGE,
          );
        }
        await this.checkReferences(manager, user.id, content);

        const revision = await revisions.save(
          revisions.create({
            instrumentId: instrument.id,
            kind: 'UPDATE',
            status: 'PENDING',
            submittedBy: user.id,
            submittedAt: new Date(),
            ...contentColumns(content),
          }),
        );
        const { hazards, protectiveEquipment } = await this.insertChildRows(
          manager,
          revision.id,
          content,
        );

        this.logger.log(`Update revision ${revision.id} of instrument ${instrument.id} submitted.`);
        // An update has no public address of its own (S05.1 AC3): `slug` is null while pending.
        return toSubmissionResponse({ ...revision, hazards, protectiveEquipment }, user, null);
      });
    } catch (error) {
      if (isOpenUpdateTaken(error)) {
        throw updateInProgress(UPDATE_PENDING_MESSAGE);
      }
      throw error;
    }
  }

  /**
   * The caller's own submissions, newest first, in one query of six columns, the instrument's
   * slug and live pointer (joined, S04.2 AC10, S05.1 AC1) and the status and note of its deletion
   * request (left-joined, S05.4 AC1, AC5): never the content, the child rows or the photo bytes
   * (S03.1 AC16). The mapper keeps the review notes only for a rejected page or request (S04.3
   * AC4) and builds `livePage` from these rows (E05-D3).
   */
  async listMine(userId: string): Promise<MySubmissions> {
    const revisions = await this.revisions
      .createQueryBuilder('revision')
      .innerJoin('revision.instrument', 'instrument')
      .leftJoinAndMapOne(
        'instrument.deletionRequest',
        DeletionRequest,
        'deletionRequest',
        'deletionRequest.instrument_id = instrument.id',
      )
      .select([
        'revision.id',
        'revision.kind',
        'revision.name',
        'revision.status',
        'revision.submittedAt',
        'revision.reviewNote',
        'instrument.id',
        'instrument.slug',
        'instrument.publishedRevisionId',
        'deletionRequest.id',
        'deletionRequest.status',
        'deletionRequest.reviewNote',
      ])
      .where('revision.submitted_by = :userId', { userId })
      .orderBy('revision.submittedAt', 'DESC')
      .addOrderBy('revision.id', 'DESC')
      .getMany();
    return toMySubmissionsResponse(revisions);
  }

  /**
   * One submission for `user` (S03.2 AC4, decision E03-D4): its author and approved admins get
   * it; anonymous callers, pending and rejected accounts, other contributors and an id that does
   * not exist all get the same 404 `NOT_FOUND`, whatever the page's status. A rejected page
   * carries the admin's note (S04.3 AC4).
   */
  async read(id: string, user: CurrentUser | null): Promise<Submission> {
    if (user === null || user.status !== 'APPROVED') {
      throw notFound();
    }
    const submission = await this.loadSubmission(
      this.dataSource.manager,
      id,
      user.role === 'ADMIN' ? null : user.id,
    );
    if (submission === null) {
      throw notFound();
    }
    return submission;
  }

  /**
   * Replaces the content of `user`'s own submission `id` with a parsed page (S03.2 AC2,
   * decision E03-D5). One transaction locks the revision row (`FOR UPDATE`, only if it is the
   * caller's; otherwise 404 `NOT_FOUND`, for an admin too). The author of an `APPROVED` revision
   * gets 409 `ALREADY_REVIEWED` (S04.2 AC10, E04-D8). Otherwise it runs S03.1's room and photo
   * checks, updates the content and `updated_at`, adds 1 to `version` under the same lock
   * (S04.2 AC9, E04-D2), and replaces the hazard and PPE rows. A `PENDING` revision is a
   * correction: `kind`, `status`, `submitted_by` and `submitted_at` stay. A `REJECTED` one is
   * resubmitted (S04.3 AC6, E04-D5): `PENDING` again with `submitted_at` now, and the reviewer,
   * review date and note cleared.
   */
  async update(
    id: string,
    user: CurrentUser | null,
    content: SafetyPageContent,
  ): Promise<Submission> {
    if (user === null || user.status !== 'APPROVED') {
      throw notFound();
    }
    return this.dataSource.transaction(async (manager) => {
      const revisions = manager.getRepository(InstrumentRevision);
      const locked = await revisions.findOne({
        select: { id: true, status: true },
        where: { id, submittedBy: user.id },
        lock: { mode: 'pessimistic_write' },
      });
      if (locked === null) {
        throw notFound();
      }
      if (locked.status === 'APPROVED') {
        throw new AppException(409, 'ALREADY_REVIEWED', 'This page has already been reviewed.');
      }
      await this.checkReferences(manager, user.id, content);

      const now = new Date();
      const resubmission =
        locked.status === 'REJECTED'
          ? {
              status: 'PENDING' as const,
              submittedAt: now,
              reviewedBy: null,
              reviewedAt: null,
              reviewNote: null,
            }
          : {};
      await revisions.update(
        { id },
        {
          ...contentColumns(content),
          ...resubmission,
          version: () => 'version + 1',
          updatedAt: now,
        },
      );
      await manager.getRepository(RevisionHazard).delete({ revisionId: id });
      await manager.getRepository(RevisionProtectiveEquipment).delete({ revisionId: id });
      await this.insertChildRows(manager, id, content);

      const submission = await this.loadSubmission(manager, id, user.id);
      if (submission === null) {
        throw notFound();
      }
      this.logger.log(
        locked.status === 'REJECTED'
          ? `Rejected revision ${id} resubmitted.`
          : `Pending revision ${id} edited.`,
      );
      return submission;
    });
  }

  /**
   * Revision `id` with its hazard and PPE rows, its submitter's id and name and its instrument's
   * slug, in one query, or null. With `submittedBy`, only that account's revision matches.
   */
  private async loadSubmission(
    manager: EntityManager,
    id: string,
    submittedBy: string | null,
  ): Promise<Submission | null> {
    const query = manager
      .getRepository(InstrumentRevision)
      .createQueryBuilder('revision')
      .leftJoinAndSelect('revision.hazards', 'hazard')
      .leftJoinAndSelect('revision.protectiveEquipment', 'ppe')
      .innerJoin('revision.submitter', 'submitter')
      .addSelect(['submitter.id', 'submitter.name'])
      .innerJoin('revision.instrument', 'instrument')
      .addSelect(['instrument.id', 'instrument.slug'])
      .where('revision.id = :id', { id });
    if (submittedBy !== null) {
      query.andWhere('revision.submitted_by = :submittedBy', { submittedBy });
    }
    const revision = await query.getOne();
    return revision === null
      ? null
      : toSubmissionResponse(revision, revision.submitter, revision.instrument.slug);
  }

  /** Inserts the hazard and PPE rows of `content` for revision `revisionId` and returns them. */
  private async insertChildRows(
    manager: EntityManager,
    revisionId: string,
    content: SafetyPageContent,
  ): Promise<Pick<SubmissionFields, 'hazards' | 'protectiveEquipment'>> {
    const hazards = content.hazards.map((hazard) => ({
      revisionId,
      hazardType: hazard.type,
      note: hazard.note,
    }));
    if (hazards.length > 0) {
      await manager.getRepository(RevisionHazard).insert(hazards);
    }
    const protectiveEquipment = content.protectiveEquipment.map((entry) => ({
      revisionId,
      equipmentItem: entry.item,
      note: entry.note,
    }));
    if (protectiveEquipment.length > 0) {
      await manager.getRepository(RevisionProtectiveEquipment).insert(protectiveEquipment);
    }
    return { hazards, protectiveEquipment };
  }

  /** 400 with a `fields` entry for each of `labRoomId` and `photoId` that fails. */
  private async checkReferences(
    manager: EntityManager,
    userId: string,
    content: SafetyPageContent,
  ): Promise<void> {
    // One after the other: both run on the transaction's single connection.
    const roomExists = await manager.getRepository(LabRoom).existsBy({ id: content.labRoomId });
    const ownPhoto = await this.photosService.isOwnedBy(content.photoId, userId, manager);
    const fields: FieldError[] = [];
    if (!roomExists) fields.push({ path: 'labRoomId', message: LAB_ROOM_MESSAGE });
    if (!ownPhoto) fields.push({ path: 'photoId', message: PHOTO_MESSAGE });
    if (fields.length > 0) {
      throw new AppException(
        400,
        'VALIDATION_FAILED',
        'Some fields are missing or invalid.',
        fields,
      );
    }
  }
}

/**
 * The content columns of a revision from a parsed page. Every column comes from the parsed body,
 * never from other request keys.
 */
function contentColumns(content: SafetyPageContent) {
  return {
    name: content.name,
    manufacturer: content.manufacturer,
    model: content.model,
    description: content.description,
    category: content.category,
    labRoomId: content.labRoomId,
    responsibleName: content.responsibleName,
    responsibleContact: content.responsibleContact,
    hazardLevel: content.hazardLevel,
    trainingRequired: content.trainingRequired,
    trainingGivenBy: content.trainingGivenBy,
    noSignificantHazards: content.noSignificantHazards,
    standardLabAttireOnly: content.standardLabAttireOnly,
    hazardPictograms: content.pictograms,
    beforeUse: content.beforeUse,
    safeOperation: content.safeOperation,
    doNot: content.doNot,
    emergency: content.emergency,
    emergencyPhone: content.emergencyPhone,
    emergencyEquipment: content.emergencyEquipment,
    photoId: content.photoId,
  } satisfies Partial<InstrumentRevision>;
}

/** 409 `UPDATE_IN_PROGRESS`: the page already has an open update (S05.1 AC6). */
function updateInProgress(message: string): AppException {
  return new AppException(409, 'UPDATE_IN_PROGRESS', message);
}

/** The one answer to a missing submission and to one the caller may not see (E03-D4). */
function notFound(): AppException {
  return new AppException(404, 'NOT_FOUND', 'Not found.');
}
