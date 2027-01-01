import { Check, Column, CreateDateColumn, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

/**
 * The site-wide count of questions sent to the model in one UTC hour (table `assistant_usage`,
 * E07 design "Data models", design doc I10). The hour is the natural key, so there is no `id`
 * (an exception to the UUID rule recorded in the design). Nothing of a question or an answer is
 * stored. Mirrors the `CreateAssistantUsage` migration exactly, including the constraint names.
 */
@Entity({ name: 'assistant_usage' })
@Check('assistant_usage_message_count_check', 'message_count >= 1')
export class AssistantUsage {
  /** The UTC start of the hour (`hourBucket`). */
  @PrimaryColumn({
    type: 'timestamptz',
    name: 'hour_bucket',
    primaryKeyConstraintName: 'assistant_usage_pkey',
  })
  hourBucket!: Date;

  @Column({ type: 'integer', name: 'message_count' })
  messageCount!: number;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' })
  updatedAt!: Date;
}
