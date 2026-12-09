import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateDeletionRequests1795722427001 implements MigrationInterface {
  name = 'CreateDeletionRequests1795722427001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "deletion_requests" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "instrument_id" uuid NOT NULL, "requested_by" uuid NOT NULL, "requested_at" TIMESTAMP WITH TIME ZONE NOT NULL, "status" text NOT NULL, "reviewed_by" uuid, "reviewed_at" TIMESTAMP WITH TIME ZONE, "review_note" text, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "deletion_requests_instrument_id_key" UNIQUE ("instrument_id"), CONSTRAINT "deletion_requests_review_check" CHECK ((status = 'PENDING' AND reviewed_by IS NULL AND reviewed_at IS NULL AND review_note IS NULL) OR (status = 'REJECTED' AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL AND review_note IS NOT NULL AND btrim(review_note) <> '')), CONSTRAINT "deletion_requests_status_check" CHECK (status IN ('PENDING', 'REJECTED')), CONSTRAINT "deletion_requests_pkey" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "deletion_requests_status_requested_at_idx" ON "deletion_requests" ("status", "requested_at") `,
    );
    await queryRunner.query(
      `ALTER TABLE "deletion_requests" ADD CONSTRAINT "deletion_requests_instrument_id_fkey" FOREIGN KEY ("instrument_id") REFERENCES "instruments"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "deletion_requests" ADD CONSTRAINT "deletion_requests_requested_by_fkey" FOREIGN KEY ("requested_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "deletion_requests" ADD CONSTRAINT "deletion_requests_reviewed_by_fkey" FOREIGN KEY ("reviewed_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "deletion_requests" DROP CONSTRAINT "deletion_requests_reviewed_by_fkey"`,
    );
    await queryRunner.query(
      `ALTER TABLE "deletion_requests" DROP CONSTRAINT "deletion_requests_requested_by_fkey"`,
    );
    await queryRunner.query(
      `ALTER TABLE "deletion_requests" DROP CONSTRAINT "deletion_requests_instrument_id_fkey"`,
    );
    await queryRunner.query(`DROP INDEX "public"."deletion_requests_status_requested_at_idx"`);
    await queryRunner.query(`DROP TABLE "deletion_requests"`);
  }
}
