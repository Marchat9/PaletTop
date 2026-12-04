import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Cancelled training sessions, and who closed a session (its organizer, the auto-close job or the
 * super-admin). The sessions closed before stay with a null `closed_by`: nobody recorded it.
 * A cancelled session also keeps the status and closing origin it had before the cancel, for a
 * restore to put them back: both columns reuse the existing enum types (`enumName` on the entity).
 *
 * `ADD VALUE` runs inside the migration transaction: Postgres accepts it since version 12 (the
 * project runs 16), as long as the new value is not used in that same transaction — it is not here.
 */
export class TrainingSessionCancelAndClosedBy1795000000000 implements MigrationInterface {
    name = 'TrainingSessionCancelAndClosedBy1795000000000';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `ALTER TYPE "public"."training_session_status_enum" ADD VALUE IF NOT EXISTS 'CANCELLED'`,
        );
        await queryRunner.query(
            `CREATE TYPE "public"."training_session_closed_by_enum" AS ENUM('ORGANIZER', 'AUTO', 'SUPER_ADMIN')`,
        );
        await queryRunner.query(
            `ALTER TABLE "training_session" ADD "closed_by" "public"."training_session_closed_by_enum"`,
        );
        await queryRunner.query(
            `ALTER TABLE "training_session" ADD "cancelled_from_status" "public"."training_session_status_enum"`,
        );
        await queryRunner.query(
            `ALTER TABLE "training_session" ADD "cancelled_from_closed_by" "public"."training_session_closed_by_enum"`,
        );
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // Postgres can't drop an enum value: 'CANCELLED' stays in the status type. The previous code
        // does not know cancelled sessions, so they go back to plain closed ones.
        await queryRunner.query(
            `UPDATE "training_session" SET "status" = 'CLOSED' WHERE "status" = 'CANCELLED'`,
        );
        await queryRunner.query(
            `ALTER TABLE "training_session" DROP COLUMN "cancelled_from_closed_by"`,
        );
        await queryRunner.query(
            `ALTER TABLE "training_session" DROP COLUMN "cancelled_from_status"`,
        );
        await queryRunner.query(`ALTER TABLE "training_session" DROP COLUMN "closed_by"`);
        await queryRunner.query(`DROP TYPE "public"."training_session_closed_by_enum"`);
    }
}
