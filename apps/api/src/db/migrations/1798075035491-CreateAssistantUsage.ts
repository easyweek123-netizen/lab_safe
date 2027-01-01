import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateAssistantUsage1798075035491 implements MigrationInterface {
  name = 'CreateAssistantUsage1798075035491';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "assistant_usage" ("hour_bucket" TIMESTAMP WITH TIME ZONE NOT NULL, "message_count" integer NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "assistant_usage_message_count_check" CHECK (message_count >= 1), CONSTRAINT "assistant_usage_pkey" PRIMARY KEY ("hour_bucket"))`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "assistant_usage"`);
  }
}
