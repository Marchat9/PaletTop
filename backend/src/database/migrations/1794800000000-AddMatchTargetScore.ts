import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Adds the points a team must reach to win a match when they differ from the tournament's
 * `pointsPerGame` (the bracket finals of a structured tournament). Null for every other match,
 * including all those played before the option existed.
 */
export class AddMatchTargetScore1794800000000 implements MigrationInterface {
    name = 'AddMatchTargetScore1794800000000';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "tournament_match" ADD "targetScore" integer`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "tournament_match" DROP COLUMN "targetScore"`);
    }
}
