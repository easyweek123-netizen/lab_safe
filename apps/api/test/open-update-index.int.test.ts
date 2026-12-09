import { EMERGENCY_EQUIPMENT } from '@labsafe/shared';
import { DataSource, QueryFailedError } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { assertTestDatabase, TEST_DATABASE_URL } from '../scripts/test-db-guard';
import { dataSourceOptions } from '../src/db/data-source';
import { Session } from '../src/modules/auth/session.entity';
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

type OpenState = 'PENDING' | 'REJECTED' | 'APPROVED';

/** The six emergency items, every one "not applicable". */
const ALL_NOT_APPLICABLE = Object.fromEntries(
  EMERGENCY_EQUIPMENT.map(({ value }) => [value, { kind: 'NOT_APPLICABLE' }]),
);

/**
 * The partial unique index of E05-D2 (S05.1 AC6): at most one `UPDATE` revision that is
 * `PENDING` or `REJECTED` per instrument. Rows go straight into the tables, inside a transaction
 * that is always rolled back.
 */
describe('instrument_revisions_one_open_update_idx', () => {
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

  /** The author, an admin, a photo, a room and one instrument. */
  async function insertParents(query: Query) {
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
    return { authorId: author!.id, adminId: admin!.id, photoId: photo!.id, labRoomId: room!.id };
  }

  async function insertInstrument(query: Query, authorId: string): Promise<string> {
    const [instrument] = (await query(
      'INSERT INTO instruments (created_by) VALUES ($1) RETURNING id',
      [authorId],
    )) as Array<{ id: string }>;
    return instrument!.id;
  }

  /** Inserts one revision of `instrumentId` with `kind` and `status` (and the review data it needs). */
  async function insertRevision(
    query: Query,
    parents: Awaited<ReturnType<typeof insertParents>>,
    instrumentId: string,
    kind: 'NEW' | 'UPDATE',
    status: OpenState,
  ): Promise<void> {
    const reviewed = status !== 'PENDING';
    await query(
      `INSERT INTO instrument_revisions (
         instrument_id, kind, status, submitted_by, submitted_at, reviewed_by, reviewed_at,
         review_note, name, description, category, lab_room_id, responsible_name,
         responsible_contact, hazard_level, training_required, no_significant_hazards,
         standard_lab_attire_only, hazard_pictograms, before_use, safe_operation, do_not,
         emergency, emergency_phone, emergency_equipment, photo_id)
       VALUES ($1, $2, $3, $4, now(), $5, $6, $7, 'Rotary evaporator', 'Removes solvents.',
         'SEPARATION_EVAPORATION', $8, 'Dr. Lee', 'lee@lab.test', 'LOW', false, true, true,
         '{}', 'Check the glassware.', 'Rotate first.', 'Do not heat a closed system.',
         'Stop and vent.', '112', $9, $10)`,
      [
        instrumentId,
        kind,
        status,
        parents.authorId,
        reviewed ? parents.adminId : null,
        reviewed ? new Date() : null,
        status === 'REJECTED' ? 'Fix the photo.' : null,
        parents.labRoomId,
        JSON.stringify(ALL_NOT_APPLICABLE),
        parents.photoId,
      ],
    );
  }

  /** An instrument with an approved `NEW` revision and then `UPDATE` revisions in `states`. */
  function updatesFailure(states: OpenState[]): Promise<Failure | undefined> {
    return failureOf(async (query) => {
      const parents = await insertParents(query);
      const instrumentId = await insertInstrument(query, parents.authorId);
      await insertRevision(query, parents, instrumentId, 'NEW', 'APPROVED');
      for (const state of states) {
        await insertRevision(query, parents, instrumentId, 'UPDATE', state);
      }
    });
  }

  const REFUSED = { code: '23505', constraint: 'instrument_revisions_one_open_update_idx' };

  it('S05.1 AC6 the migrated index is unique and partial on open updates', async () => {
    const rows = await dataSource.query<Array<{ indexdef: string }>>(
      `SELECT indexdef FROM pg_indexes WHERE indexname = 'instrument_revisions_one_open_update_idx'`,
    );

    expect(rows).toHaveLength(1);
    expect(rows[0]!.indexdef).toContain('CREATE UNIQUE INDEX');
    expect(rows[0]!.indexdef).toContain('(instrument_id)');
    expect(rows[0]!.indexdef).toMatch(/kind = 'UPDATE'/);
    expect(rows[0]!.indexdef).toMatch(/PENDING/);
    expect(rows[0]!.indexdef).toMatch(/REJECTED/);
  });

  it('S05.1 AC6 the entities match the migrated tables (no pending schema change)', async () => {
    const pending = await dataSource.driver.createSchemaBuilder().log();

    expect(pending.upQueries.map(({ query }) => query)).toEqual([]);
  });

  it('S05.1 AC6 refuses a second pending update of one instrument', async () => {
    expect(await updatesFailure(['PENDING', 'PENDING'])).toEqual(REFUSED);
  });

  it('S05.1 AC6 refuses a pending and a rejected update of one instrument together', async () => {
    expect(await updatesFailure(['REJECTED', 'PENDING'])).toEqual(REFUSED);
    expect(await updatesFailure(['PENDING', 'REJECTED'])).toEqual(REFUSED);
  });

  it('S05.1 AC6 refuses a second rejected update of one instrument', async () => {
    expect(await updatesFailure(['REJECTED', 'REJECTED'])).toEqual(REFUSED);
  });

  it('S05.1 AC6 accepts approved updates next to one pending update', async () => {
    expect(await updatesFailure(['APPROVED', 'APPROVED', 'PENDING'])).toBeUndefined();
    expect(await updatesFailure(['APPROVED', 'REJECTED'])).toBeUndefined();
  });

  it('S05.1 AC6 accepts one open update on each of two instruments, and pending NEW pages', async () => {
    const failure = await failureOf(async (query) => {
      const parents = await insertParents(query);
      const first = await insertInstrument(query, parents.authorId);
      const second = await insertInstrument(query, parents.authorId);
      await insertRevision(query, parents, first, 'UPDATE', 'PENDING');
      await insertRevision(query, parents, second, 'UPDATE', 'PENDING');
      await insertRevision(query, parents, first, 'NEW', 'PENDING');
      await insertRevision(query, parents, first, 'NEW', 'REJECTED');
    });

    expect(failure).toBeUndefined();
  });
});
