import { MigrationInterface, QueryRunner } from 'typeorm';

export class ReplaceShowPlayersByTeamDisplay1795500000000 implements MigrationInterface {
    name = 'ReplaceShowPlayersByTeamDisplay1795500000000';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `ALTER TABLE "tournament" ADD "teamDisplay" character varying(20) NOT NULL DEFAULT 'number_players'`,
        );
        // Players shown stays « name + players », hidden stays the name alone.
        await queryRunner.query(
            `UPDATE "tournament" SET "teamDisplay" = CASE WHEN "showPlayers" THEN 'name_players' ELSE 'name' END`,
        );
        await queryRunner.query(`ALTER TABLE "tournament" DROP COLUMN "showPlayers"`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `ALTER TABLE "tournament" ADD "showPlayers" boolean NOT NULL DEFAULT true`,
        );
        await queryRunner.query(
            `UPDATE "tournament" SET "showPlayers" = ("teamDisplay" <> 'name')`,
        );
        await queryRunner.query(`ALTER TABLE "tournament" DROP COLUMN "teamDisplay"`);
    }
}
