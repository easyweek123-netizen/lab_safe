import { EMERGENCY_EQUIPMENT } from '@labsafe/shared';
import { DataSource, QueryFailedError } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { assertTestDatabase, TEST_DATABASE_URL } from '../scripts/test-db-guard';
import { dataSourceOptions } from '../src/db/data-source';
import { Session } from '../src/modules/auth/session.entity';
import { DeletionRequest } from '../src/modules/instruments/deletion-request.entity';
import { InstrumentRevision } from '../src/modules/instruments/instrument-revision.entity';
import { Instrument } from '../src/modules/instruments/instrument.entity';
import { RevisionHazard } from '../src/modules/instruments/revision-hazard.entity';
import { RevisionProtectiveEquipment } from '../src/modules/instruments/revision-protective-equipment.entity';
import { LabRoom } from '../src/modules/meta/lab-room.entity';
import { Photo } from '../src/modules/photos/photo.entity';
import { User } from '../src/modules/users/user.entity';

type Query = (sql: string, parameters?: unknown[]) => Promise<unknown>;

/** How a statement failed: its SQL state and the constraint it broke. */
interface Failure {
  code: string | undefined;
  constraint: string | undefined;
}

interface Parents {
  authorId: string;
  adminId: string;
  instrumentId: string;
}

/** The review columns of one request row. */
interface Review {
  status: string;
  reviewed?: boolean;
  note?: string | null;
}

/** The six emergency items, every one "not applicable". */
const ALL_NOT_APPLICABLE = Object.fromEntries(
  EMERGENCY_EQUIPMENT.map(({ value }) => [value, { kind: 'NOT_APPLICABLE' }]),
);

/**
 * The table `deletion_requests` of E05-D4 (S05.4 AC6): one row per instrument, removed with its
 * instrument, with the same review CHECK shape as `instrument_revisions`. Rows go straight into
 * the tables, inside a transaction that is always rolled back.
 */
describe('deletion_requests', () => {
  let dataSource: DataSource;

  beforeAll(async () => {
    assertTestDatabase(TEST_DATABASE_URL);
    dataSource = new DataSource({
      ...dataSourceOptions(TEST_DATABASE_URL),
      entities: [
        User,
        Session,
        LabRoom,
        Photo,
        Instrument,
        InstrumentRevision,
        RevisionHazard,
        RevisionProtectiveEquipment,
        DeletionRequest,
      ],
    });
    await dataSource.initialize();
  });

  afterAll(async () => {
    await dataSource.destroy();
  });

  /** Runs `work` in one transaction that is always rolled back; returns how it failed, if it did. */
  async function failureOf(work: (query: Query) => Promise<void>): Promise<Failure | undefined> {
    const runner = dataSource.createQueryRunner();
    await runner.startTransaction();
    try {
      await work((sql, parameters) => runner.query(sql, parameters));
      return undefined;
    } catch (error: unknown) {
      expect(error).toBeInstanceOf(QueryFailedError);
      const driverError = (
        error as QueryFailedError<Error & { code?: string; constraint?: string }>
      ).driverError;
      return { code: driverError.code, constraint: driverError.constraint };
    } finally {
      await runner.rollbackTransaction();
      await runner.release();
    }
  }

  /** The author, an admin and one published instrument with its approved revision. */
  async function insertParents(query: Query): Promise<Parents> {
    const [author] = (await query(
      `INSERT INTO users (name, email, password_hash, role, status)
       VALUES ('Sara', 'sara@lab.test', 'x', 'CONTRIBUTOR', 'APPROVED') RETURNING id`,
    )) as Array<{ id: string }>;
    const [admin] = (await query(
      `INSERT INTO users (name, email, password_hash, role, status)
       VALUES ('Ada', 'ada@lab.test', 'x', 'ADMIN', 'APPROVED') RETURNING id`,
    )) as Array<{ id: string }>;
    const [photo] = (await query(
      `INSERT INTO photos (owner_id, content_type, bytes, width, height)
       VALUES ($1, 'image/jpeg', '\\xffd8ffd9'::bytea, 1, 1) RETURNING id`,
      [author!.id],
    )) as Array<{ id: string }>;
    const [room] = (await query('SELECT id FROM lab_rooms ORDER BY code LIMIT 1')) as Array<{
      id: string;
    }>;
    const [instrument] = (await query(
      'INSERT INTO instruments (created_by) VALUES ($1) RETURNING id',
      [author!.id],
    )) as Array<{ id: string }>;
    const [revision] = (await query(
      `INSERT INTO instrument_revisions (
         instrument_id, kind, status, submitted_by, submitted_at, reviewed_by, reviewed_at,
         name, description, category, lab_room_id, responsible_name, responsible_contact,
         hazard_level, training_required, no_significant_hazards, standard_lab_attire_only,
         hazard_pictograms, before_use, safe_operation, do_not, emergency, emergency_phone,
         emergency_equipment, photo_id)
       VALUES ($1, 'NEW', 'APPROVED', $2, now(), $3, now(), 'Rotary evaporator',
         'Removes solvents.', 'SEPARATION_EVAPORATION', $4, 'Dr. Lee', 'lee@lab.test', 'LOW',
         false, true, true, '{}', 'Check the glassware.', 'Rotate first.',
         'Do not heat a closed system.', 'Stop and vent.', '112', $5, $6)
       RETURNING id`,
      [
        instrument!.id,
        author!.id,
        admin!.id,
        room!.id,
        JSON.stringify(ALL_NOT_APPLICABLE),
        photo!.id,
      ],
    )) as Array<{ id: string }>;
    await query(
      `UPDATE instruments SET slug = 'rotary-evaporator', published_revision_id = $2 WHERE id = $1`,
      [instrument!.id, revision!.id],
    );
    return { authorId: author!.id, adminId: admin!.id, instrumentId: instrument!.id };
  }

  /** Inserts one request of `parents.instrumentId` with the review columns of `review`. */
  async function insertRequest(query: Query, parents: Parents, review: Review): Promise<void> {
    const reviewed = review.reviewed ?? review.status !== 'PENDING';
    await query(
      `INSERT INTO deletion_requests (instrument_id, requested_by, requested_at, status,
         reviewed_by, reviewed_at, review_note)
       VALUES ($1, $2, now(), $3, $4, $5, $6)`,
      [
        parents.instrumentId,
        parents.authorId,
        review.status,
        reviewed ? parents.adminId : null,
        reviewed ? new Date() : null,
        review.note ?? null,
      ],
    );
  }

  function requestFailure(review: Review): Promise<Failure | undefined> {
    return failureOf(async (query) => {
      await insertRequest(query, await insertParents(query), review);
    });
  }

  const REVIEW_REFUSED = { code: '23514', constraint: 'deletion_requests_review_check' };

  it('S05.4 AC6 the entities match the migrated tables (no pending schema change)', async () => {
    const pending = await dataSource.driver.createSchemaBuilder().log();

    expect(pending.upQueries.map(({ query }) => query)).toEqual([]);
  });

  it('S05.4 AC6 the migrated table has the queue index and a unique instrument_id', async () => {
    const rows = await dataSource.query<Array<{ indexname: string; indexdef: string }>>(
      `SELECT indexname, indexdef FROM pg_indexes WHERE tablename = 'deletion_requests'`,
    );
    const byName = new Map(rows.map(({ indexname, indexdef }) => [indexname, indexdef]));

    expect(byName.get('deletion_requests_status_requested_at_idx')).toContain(
      '(status, requested_at)',
    );
    expect(byName.get('deletion_requests_instrument_id_key')).toContain('UNIQUE');
  });

  it('S05.4 AC6 accepts a pending request and a rejected one with a note', async () => {
    expect(await requestFailure({ status: 'PENDING' })).toBeUndefined();
    expect(await requestFailure({ status: 'REJECTED', note: 'Still in use.' })).toBeUndefined();
  });

  it('S05.4 AC6 refuses a second request for one instrument', async () => {
    const failure = await failureOf(async (query) => {
      const parents = await insertParents(query);
      await insertRequest(query, parents, { status: 'REJECTED', note: 'Still in use.' });
      await insertRequest(query, parents, { status: 'PENDING' });
    });

    expect(failure).toEqual({ code: '23505', constraint: 'deletion_requests_instrument_id_key' });
  });

  it.each<[string, Review]>([
    ['a pending request with a note', { status: 'PENDING', note: 'Still in use.' }],
    ['a pending request with a reviewer', { status: 'PENDING', reviewed: true }],
    ['a rejected request without a note', { status: 'REJECTED' }],
    ['a rejected request with a note of only spaces', { status: 'REJECTED', note: '   ' }],
    ['a rejected request without a reviewer', { status: 'REJECTED', reviewed: false, note: 'x' }],
  ])('S05.4 AC6 refuses %s', async (_what, review) => {
    expect(await requestFailure(review)).toEqual(REVIEW_REFUSED);
  });

  it('S05.4 AC6 the status CHECK allows exactly DELETION_REQUEST_STATUSES', async () => {
    const rows = await dataSource.query<Array<{ definition: string }>>(
      `SELECT pg_get_constraintdef(oid) AS definition FROM pg_constraint
       WHERE conname = 'deletion_requests_status_check'`,
    );

    expect(rows).toHaveLength(1);
    expect(rows[0]!.definition).toContain("'PENDING'");
    expect(rows[0]!.definition).toContain("'REJECTED'");
    expect(rows[0]!.definition).not.toContain('APPROVED');
    // An unknown status also fails the review CHECK, which PostgreSQL reports first.
    expect((await requestFailure({ status: 'APPROVED', note: null }))?.code).toBe('23514');
  });

  it('S05.4 AC6 removes the request when its instrument is deleted', async () => {
    let remaining: unknown;
    const failure = await failureOf(async (query) => {
      const parents = await insertParents(query);
      await insertRequest(query, parents, { status: 'PENDING' });
      await query(
        'UPDATE instruments SET slug = NULL, published_revision_id = NULL WHERE id = $1',
        [parents.instrumentId],
      );
      await query('DELETE FROM instrument_revisions WHERE instrument_id = $1', [
        parents.instrumentId,
      ]);
      await query('DELETE FROM instruments WHERE id = $1', [parents.instrumentId]);
      remaining = await query('SELECT id FROM deletion_requests');
    });

    expect(failure).toBeUndefined();
    expect(remaining).toEqual([]);
  });
});
