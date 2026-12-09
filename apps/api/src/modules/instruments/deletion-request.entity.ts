import { DELETION_REQUEST_STATUSES, type DeletionRequestStatus } from '@labsafe/shared';
import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
  Unique,
  UpdateDateColumn,
} from 'typeorm';
import { sqlList } from '../../db/sql-list';
import { User } from '../users/user.entity';
import { Instrument } from './instrument.entity';

/**
 * A contributor's request to delete their published page (table `deletion_requests`, E05 design
 * "Data models", E05-D4). One row per instrument, reused when the author asks again; it goes with
 * its instrument (`ON DELETE CASCADE`), so deleting a page needs no extra step. Mirrors the
 * `CreateDeletionRequests` migration exactly, including the constraint names. The review CHECK
 * has the shape of `instrument_revisions_review_check` without `APPROVED`.
 */
@Entity({ name: 'deletion_requests' })
@Unique('deletion_requests_instrument_id_key', ['instrumentId'])
@Index('deletion_requests_status_requested_at_idx', ['status', 'requestedAt'])
@Check('deletion_requests_status_check', `status IN (${sqlList(DELETION_REQUEST_STATUSES)})`)
@Check(
  'deletion_requests_review_check',
  `(status = 'PENDING' AND reviewed_by IS NULL AND reviewed_at IS NULL AND review_note IS NULL) OR (status = 'REJECTED' AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL AND review_note IS NOT NULL AND btrim(review_note) <> '')`,
)
export class DeletionRequest {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'deletion_requests_pkey' })
  id!: string;

  @Column({ type: 'uuid', name: 'instrument_id' })
  instrumentId!: string;

  // `ManyToOne` with the named unique key above, not `OneToOne`, so the key keeps its name.
  @ManyToOne(() => Instrument, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({
    name: 'instrument_id',
    foreignKeyConstraintName: 'deletion_requests_instrument_id_fkey',
  })
  instrument!: Relation<Instrument>;

  @Column({ type: 'uuid', name: 'requested_by' })
  requestedBy!: string;

  @ManyToOne(() => User, { onDelete: 'RESTRICT', nullable: false })
  @JoinColumn({
    name: 'requested_by',
    foreignKeyConstraintName: 'deletion_requests_requested_by_fkey',
  })
  requester!: Relation<User>;

  /** The latest request; set again when the author asks after a rejection (S05.4 AC6). */
  @Column({ type: 'timestamptz', name: 'requested_at' })
  requestedAt!: Date;

  @Column({ type: 'text' })
  status!: DeletionRequestStatus;

  @Column({ type: 'uuid', name: 'reviewed_by', nullable: true })
  reviewedBy!: string | null;

  @ManyToOne(() => User, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({
    name: 'reviewed_by',
    foreignKeyConstraintName: 'deletion_requests_reviewed_by_fkey',
  })
  reviewer!: Relation<User> | null;

  @Column({ type: 'timestamptz', name: 'reviewed_at', nullable: true })
  reviewedAt!: Date | null;

  /** Only on a `REJECTED` request; shown only to its author. */
  @Column({ type: 'text', name: 'review_note', nullable: true })
  reviewNote!: string | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' })
  updatedAt!: Date;
}
