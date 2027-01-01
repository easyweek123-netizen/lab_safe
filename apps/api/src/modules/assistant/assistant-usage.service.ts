import { Inject, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import { APP_CONFIG, type AppConfig } from '../../common/config';
import { AssistantUsage } from './assistant-usage.entity';
import { hourBucket } from './hour-bucket';

/**
 * Adds 1 to the hour's count unless it has reached `AI_HOURLY_LIMIT`, in one atomic statement
 * (design doc I10, E07-D5): the row lock of `ON CONFLICT … DO UPDATE` makes two last questions
 * of an hour wait for each other, and the second finds the limit reached (S07.3 AC5). No read
 * before the write and no transaction around the model call.
 */
const RESERVE_SQL = `INSERT INTO assistant_usage (hour_bucket, message_count) VALUES ($1, 1)
ON CONFLICT (hour_bucket) DO UPDATE
  SET message_count = assistant_usage.message_count + 1, updated_at = now()
  WHERE assistant_usage.message_count < $2
RETURNING message_count`;

/** The shared hourly count of questions sent to the model (S07.3). */
@Injectable()
export class AssistantUsageService {
  constructor(
    @InjectRepository(AssistantUsage) private readonly usage: Repository<AssistantUsage>,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  /**
   * Counts one question in the hour of `now`. False when the hour has reached the limit: then
   * nothing changes and the question must not reach the model.
   */
  async reserve(now: Date): Promise<boolean> {
    const rows = await this.usage.query<{ message_count: number }[]>(RESERVE_SQL, [
      hourBucket(now),
      this.config.AI_HOURLY_LIMIT,
    ]);
    return rows.length === 1;
  }
}
