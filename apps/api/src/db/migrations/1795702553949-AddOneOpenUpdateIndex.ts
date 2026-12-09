import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddOneOpenUpdateIndex1795702553949 implements MigrationInterface {
  name = 'AddOneOpenUpdateIndex1795702553949';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE UNIQUE INDEX "instrument_revisions_one_open_update_idx" ON "instrument_revisions" ("instrument_id") WHERE kind = 'UPDATE' AND status IN ('PENDING', 'REJECTED')`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."instrument_revisions_one_open_update_idx"`);
  }
}
