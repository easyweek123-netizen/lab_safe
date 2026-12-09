import type { CurrentUser, DeletionRequest as DeletionRequestResponse } from '@labsafe/shared';
import { Injectable, Logger } from '@nestjs/common';
import { DataSource, QueryFailedError } from 'typeorm';
import { AppException } from '../../common/app.exception';
import { DeletionRequest } from '../instruments/deletion-request.entity';
import { Instrument } from '../instruments/instrument.entity';
import { toDeletionRequestResponse } from './deletion-request.response';

/** S05.4 AC7. */
const NOT_AUTHOR_MESSAGE = "Only the page's author can request its deletion.";
const ADMIN_MESSAGE = 'Admins delete pages directly.';
const ALREADY_REQUESTED_MESSAGE = 'Deletion has already been requested.';

/** The unique key of E05-D4: at most one deletion request per instrument. */
const ONE_REQUEST_KEY = 'deletion_requests_instrument_id_key';

/** True if `error` is the one-request key refusing a second row for an instrument. */
function isRequestTaken(error: unknown): boolean {
  if (!(error instanceof QueryFailedError)) return false;
  const driverError = error.driverError as { code?: unknown; constraint?: unknown };
  return driverError.code === '23505' && driverError.constraint === ONE_REQUEST_KEY;
}

function alreadyRequested(): AppException {
  return new AppException(409, 'DELETION_ALREADY_REQUESTED', ALREADY_REQUESTED_MESSAGE);
}

/**
 * The author's deletion requests (table `deletion_requests`, E05-D4). Never writes the instrument
 * or its revisions: the page stays public until an admin deletes it (S05.4 AC2).
 */
@Injectable()
export class DeletionRequestsService {
  private readonly logger = new Logger(DeletionRequestsService.name);

  constructor(private readonly dataSource: DataSource) {}

  /**
   * Requests deletion of the published page at `slug` for its author, under the instrument's row
   * lock: a first request is inserted, a rejected one becomes pending again on the same row with
   * a new date and its review cleared (S05.4 AC6). A page that isn't published is 404; anyone but
   * the author, or an admin, 403; a pending request 409 `DELETION_ALREADY_REQUESTED` (AC7).
   */
  async request(slug: string, user: CurrentUser): Promise<DeletionRequestResponse> {
    try {
      return await this.dataSource.transaction(async (manager) => {
        const instrument = await manager.getRepository(Instrument).findOne({
          select: { id: true, createdBy: true },
          where: { slug },
          lock: { mode: 'pessimistic_write' },
        });
        if (instrument === null) {
          throw new AppException(404, 'NOT_FOUND', 'Not found.');
        }
        if (instrument.createdBy !== user.id) {
          throw new AppException(403, 'FORBIDDEN', NOT_AUTHOR_MESSAGE);
        }
        if (user.role === 'ADMIN') {
          throw new AppException(403, 'FORBIDDEN', ADMIN_MESSAGE);
        }

        const requests = manager.getRepository(DeletionRequest);
        const existing = await requests.findOne({
          select: { id: true, status: true },
          where: { instrumentId: instrument.id },
        });
        if (existing?.status === 'PENDING') {
          throw alreadyRequested();
        }

        const requestedAt = new Date();
        let id: string;
        if (existing === null) {
          const inserted = await requests.save(
            requests.create({
              instrumentId: instrument.id,
              requestedBy: user.id,
              requestedAt,
              status: 'PENDING',
              reviewedBy: null,
              reviewedAt: null,
              reviewNote: null,
            }),
          );
          id = inserted.id;
        } else {
          await requests.update(
            { id: existing.id },
            {
              requestedBy: user.id,
              requestedAt,
              status: 'PENDING',
              reviewedBy: null,
              reviewedAt: null,
              reviewNote: null,
            },
          );
          id = existing.id;
        }

        this.logger.log(`Deletion request ${id} of instrument ${instrument.id} submitted.`);
        return toDeletionRequestResponse({ id, status: 'PENDING', requestedAt });
      });
    } catch (error) {
      if (isRequestTaken(error)) {
        throw alreadyRequested();
      }
      throw error;
    }
  }
}
