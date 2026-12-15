import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Adds the switch of the « nothing to clean » notification to the stored `notifications` setting,
 * on by default. Without it the stored value would miss a key, be judged invalid and be replaced
 * by the defaults, turning back on what the super-admin had switched off.
 */
export class AddCleanupNothingNotification1795600000000 implements MigrationInterface {
    name = 'AddCleanupNothingNotification1795600000000';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `UPDATE "app_setting" SET "value" = '{"cleanup_nothing": true}'::jsonb || "value" WHERE "key" = 'notifications'`,
        );
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `UPDATE "app_setting" SET "value" = "value" - 'cleanup_nothing' WHERE "key" = 'notifications'`,
        );
    }
}
