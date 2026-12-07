import { Controller, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import { ClientIp } from 'src/decorators/client-ip.decorator';
import { NotificationEventType } from 'src/modules/notifications/notification-event.types';
import { NotificationService } from 'src/modules/notifications/notification.service';
import { SuperAdminAuthGuard } from './super-admin-auth.guard';

@Controller('super-admin')
@UseGuards(SuperAdminAuthGuard)
export class SuperAdminController {
    constructor(private readonly notifications: NotificationService) {}

    @Post('login')
    @HttpCode(HttpStatus.OK)
    login(@ClientIp() ip: string): void {
        // The guard performs the entire password + lockout check; reaching
        // this handler at all means authentication already succeeded. Only this route reports a
        // success: every other super-admin route re-checks the password on each call.
        this.notifications.publish({
            type: NotificationEventType.SUPER_ADMIN_LOGIN,
            ip,
            outcome: 'success',
            attempts: 1,
        });
    }
}
