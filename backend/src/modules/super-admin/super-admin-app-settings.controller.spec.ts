import { NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { AppSettingKey } from 'src/enum/app-setting.enum';
import { NotificationEventType } from 'src/modules/notifications/notification-event.types';
import { NotificationService } from 'src/modules/notifications/notification.service';
import { AppSettingsService } from 'src/modules/app-settings/app-settings.service';
import { SuperAdminAppSettingsController } from './super-admin-app-settings.controller';

function build() {
    const publish = vi.fn();
    const settings = {
        get: vi.fn(async () => 4),
        update: vi.fn(async () => ({ key: 'max_consolation_count', value: 6 })),
        reset: vi.fn(async () => ({ key: 'max_consolation_count', value: 4 })),
    };
    const controller = new SuperAdminAppSettingsController(
        settings as unknown as AppSettingsService,
        { publish } as unknown as NotificationService,
    );
    return { controller, settings, publish };
}

describe('SuperAdminAppSettingsController notifications', () => {
    it('tells the super-admin what an update changed, and from which IP', async () => {
        const { controller, publish } = build();

        await controller.update(
            AppSettingKey.MAX_CONSOLATION_COUNT,
            { password: 'pw', value: 6 },
            '1.2.3.4',
        );

        expect(publish).toHaveBeenCalledWith({
            type: NotificationEventType.APP_SETTING_CHANGED,
            ip: '1.2.3.4',
            key: AppSettingKey.MAX_CONSOLATION_COUNT,
            action: 'update',
            previous: 4,
            next: 6,
        });
    });

    it('tells a reset too, and so for the notification setting itself', async () => {
        const { controller, publish } = build();

        await controller.reset(AppSettingKey.NOTIFICATIONS, { password: 'pw' }, '1.2.3.4');

        expect(publish).toHaveBeenCalledWith(
            expect.objectContaining({
                type: NotificationEventType.APP_SETTING_CHANGED,
                key: AppSettingKey.NOTIFICATIONS,
                action: 'reset',
            }),
        );
    });

    it('says nothing when the update is refused', async () => {
        const { controller, settings, publish } = build();
        settings.update.mockRejectedValue(new Error('invalid'));

        await expect(
            controller.update(
                AppSettingKey.MAX_CONSOLATION_COUNT,
                { password: 'pw', value: 0 },
                '1.2.3.4',
            ),
        ).rejects.toThrow('invalid');
        expect(publish).not.toHaveBeenCalled();
    });

    it('refuses an unknown key before touching anything', async () => {
        const { controller, settings, publish } = build();

        await expect(
            controller.update('nope', { password: 'pw', value: 1 }, '1.2.3.4'),
        ).rejects.toBeInstanceOf(NotFoundException);
        expect(settings.update).not.toHaveBeenCalled();
        expect(publish).not.toHaveBeenCalled();
    });
});
