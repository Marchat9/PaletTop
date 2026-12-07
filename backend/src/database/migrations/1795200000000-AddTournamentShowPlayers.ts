import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddTournamentShowPlayers1795200000000 implements MigrationInterface {
    name = 'AddTournamentShowPlayers1795200000000';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `ALTER TABLE "tournament" ADD "showPlayers" boolean NOT NULL DEFAULT true`,
        );
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "tournament" DROP COLUMN "showPlayers"`);
    }
}
