import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Lets a tournament choose how its teams are shown (name, name and players, number and players,
 * players).
 *
 * The existing tournaments keep showing the name alone, as before; the tournaments created from
 * now on default to "number_players".
 */
export class AddTournamentTeamDisplay1795500000000 implements MigrationInterface {
    name = 'AddTournamentTeamDisplay1795500000000';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `ALTER TABLE "tournament" ADD "teamDisplay" character varying(20) NOT NULL DEFAULT 'name'`,
        );
        await queryRunner.query(
            `ALTER TABLE "tournament" ALTER COLUMN "teamDisplay" SET DEFAULT 'number_players'`,
        );
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "tournament" DROP COLUMN "teamDisplay"`);
    }
}
