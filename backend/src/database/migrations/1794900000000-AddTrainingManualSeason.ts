import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Adds the manual seasons of a training: each one replaces the automatic seasons (1 September to
 * 31 August) from its start until its end, the next manual season or the switch back.
 */
export class AddTrainingManualSeason1794900000000 implements MigrationInterface {
    name = 'AddTrainingManualSeason1794900000000';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `CREATE TABLE "training_manual_season" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "name" character varying NOT NULL, "startsOn" date NOT NULL, "endsOn" date, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "training_id" uuid NOT NULL, CONSTRAINT "UQ_bd521126ce6a6f6b76b2eebb8ef" UNIQUE ("training_id", "startsOn"), CONSTRAINT "PK_2a97af7eba85184e76a811d12e0" PRIMARY KEY ("id"))`,
        );
        await queryRunner.query(
            `ALTER TABLE "training_manual_season" ADD CONSTRAINT "FK_126130d0c5cb3ad3b5da23fb8b9" FOREIGN KEY ("training_id") REFERENCES "training"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
        );
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `ALTER TABLE "training_manual_season" DROP CONSTRAINT "FK_126130d0c5cb3ad3b5da23fb8b9"`,
        );
        await queryRunner.query(`DROP TABLE "training_manual_season"`);
    }
}
