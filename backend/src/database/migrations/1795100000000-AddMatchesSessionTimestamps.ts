import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Adds when a round (matches session) was opened and closed, for the summary sent when a
 * tournament is completed. Null for every round that existed before the columns.
 */
export class AddMatchesSessionTimestamps1795100000000 implements MigrationInterface {
    name = 'AddMatchesSessionTimestamps1795100000000';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `ALTER TABLE "matches_session" ADD "openedAt" TIMESTAMP WITH TIME ZONE`,
        );
        await queryRunner.query(
            `ALTER TABLE "matches_session" ADD "closedAt" TIMESTAMP WITH TIME ZONE`,
        );
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "matches_session" DROP COLUMN "closedAt"`);
        await queryRunner.query(`ALTER TABLE "matches_session" DROP COLUMN "openedAt"`);
    }
}
