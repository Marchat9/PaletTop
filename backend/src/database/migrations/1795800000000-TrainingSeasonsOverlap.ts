import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Lets custom seasons overlap: every custom season gets an explicit end (the one it effectively
 * had: its own end cut by the start of the next season of the training, or 31 August of its school
 * year when it was the last one and had none), the (training, start) uniqueness goes, and a
 * session can be left out of the statistics.
 *
 * The ends filled in `up` are not reverted by `down`.
 */
export class TrainingSeasonsOverlap1795800000000 implements MigrationInterface {
    name = 'TrainingSeasonsOverlap1795800000000';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            UPDATE "training_manual_season" AS season
            SET "endsOn" = effective."end"
            FROM (
                SELECT
                    id,
                    LEAST(
                        COALESCE(
                            "endsOn",
                            make_date(
                                (EXTRACT(YEAR FROM "startsOn")::int
                                    + CASE WHEN EXTRACT(MONTH FROM "startsOn") >= 9 THEN 1 ELSE 0 END),
                                8,
                                31
                            )
                        ),
                        COALESCE(
                            LEAD("startsOn") OVER (PARTITION BY training_id ORDER BY "startsOn") - 1,
                            'infinity'::date
                        )
                    ) AS "end"
                FROM "training_manual_season"
            ) AS effective
            WHERE season.id = effective.id
        `);
        await queryRunner.query(
            `ALTER TABLE "training_manual_season" ALTER COLUMN "endsOn" SET NOT NULL`,
        );
        await queryRunner.query(
            `ALTER TABLE "training_manual_season" DROP CONSTRAINT "UQ_bd521126ce6a6f6b76b2eebb8ef"`,
        );
        await queryRunner.query(
            `ALTER TABLE "training_session" ADD "counts_in_stats" boolean NOT NULL DEFAULT true`,
        );
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "training_session" DROP COLUMN "counts_in_stats"`);
        await queryRunner.query(
            `ALTER TABLE "training_manual_season" ADD CONSTRAINT "UQ_bd521126ce6a6f6b76b2eebb8ef" UNIQUE ("training_id", "startsOn")`,
        );
        await queryRunner.query(
            `ALTER TABLE "training_manual_season" ALTER COLUMN "endsOn" DROP NOT NULL`,
        );
    }
}
