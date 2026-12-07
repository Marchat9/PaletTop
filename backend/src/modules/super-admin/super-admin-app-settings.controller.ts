import { ClientIp } from 'src/decorators/client-ip.decorator';
import { NotificationEventType } from 'src/modules/notifications/notification-event.types';
import { NotificationService } from 'src/modules/notifications/notification.service';
import {
    Body,
    Controller,
    HttpCode,
    HttpStatus,
    NotFoundException,
    Param,
    Post,
    Put,
    UseGuards,
} from '@nestjs/common';
import { AppSettingKey } from 'src/enum/app-setting.enum';
import { isAppSettingKey } from 'src/modules/app-settings/app-setting.definitions';
import { AppSettingDetailDto } from 'src/modules/app-settings/app-setting.dto';
import { AppSettingsService } from 'src/modules/app-settings/app-settings.service';
import { SuperAdminActionDto } from './dto/super-admin-action.dto';
import { SuperAdminAppSettingUpdateDto } from './dto/super-admin-app-setting-update.dto';
import { SuperAdminAuthGuard } from './super-admin-auth.guard';

function toKey(key: string): AppSettingKey {
    if (!isAppSettingKey(key)) {
        throw new NotFoundException(`Paramètre inconnu : « ${key} ».`);
    }
    return key;
}

/**
 * Every setting, whatever its scope: read, edit and reset by the super-admin. All routes carry the
 * super-admin password in the body (read by `SuperAdminAuthGuard`), hence POST for the list.
 */
@Controller('super-admin/app-settings')
@UseGuards(SuperAdminAuthGuard)
export class SuperAdminAppSettingsController {
    constructor(
        private readonly appSettingsService: AppSettingsService,
        private readonly notifications: NotificationService,
    ) {}

    @Post('list')
    @HttpCode(HttpStatus.OK)
    findAll(@Body() _dto: SuperAdminActionDto): Promise<AppSettingDetailDto[]> {
        return this.appSettingsService.findAll();
    }

    @Put(':key')
    async update(
        @Param('key') key: string,
        @Body() dto: SuperAdminAppSettingUpdateDto,
        @ClientIp() ip: string,
    ): Promise<AppSettingDetailDto> {
        const settingKey = toKey(key);
        const previous = await this.appSettingsService.get(settingKey);
        const saved = await this.appSettingsService.update(settingKey, dto.value);
        this.notifySettingChanged(settingKey, 'update', previous, saved.value, ip);
        return saved;
    }

    @Post(':key/reset')
    @HttpCode(HttpStatus.OK)
    async reset(
        @Param('key') key: string,
        @Body() _dto: SuperAdminActionDto,
        @ClientIp() ip: string,
    ): Promise<AppSettingDetailDto> {
        const settingKey = toKey(key);
        const previous = await this.appSettingsService.get(settingKey);
        const saved = await this.appSettingsService.reset(settingKey);
        this.notifySettingChanged(settingKey, 'reset', previous, saved.value, ip);
        return saved;
    }

    /** Never switchable, the notification settings included: see `APP_SETTING_CHANGED`. */
    private notifySettingChanged(
        key: AppSettingKey,
        action: 'update' | 'reset',
        previous: unknown,
        next: unknown,
        ip: string,
    ): void {
        this.notifications.publish({
            type: NotificationEventType.APP_SETTING_CHANGED,
            ip,
            key,
            action,
            previous,
            next,
        });
    }
}
