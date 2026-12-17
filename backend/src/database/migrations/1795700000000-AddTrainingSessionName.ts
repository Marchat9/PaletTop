import { MigrationInterface, QueryRunner } from 'typeorm';

/** Adds the optional name an admin can give to a training session. */
export class AddTrainingSessionName1795700000000 implements MigrationInterface {
    name = 'AddTrainingSessionName1795700000000';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "training_session" ADD "name" character varying(60)`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "training_session" DROP COLUMN "name"`);
    }
}
