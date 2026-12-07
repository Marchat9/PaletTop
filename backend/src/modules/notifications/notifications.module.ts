import { Global, Module } from '@nestjs/common';
import { NOTIFICATION_CHANNELS, NotificationChannel } from './notification-channel';
import { DEFAULT_NOTIFICATION_POLICIES, NOTIFICATION_POLICIES } from './notification-policy';
import { NotificationService } from './notification.service';

const NO_CHANNELS: NotificationChannel[] = [];

/** Global: any service can publish a notification. Channels are added to the provider below. */
@Global()
@Module({
    providers: [
        NotificationService,
        { provide: NOTIFICATION_CHANNELS, useValue: NO_CHANNELS },
        { provide: NOTIFICATION_POLICIES, useValue: DEFAULT_NOTIFICATION_POLICIES },
    ],
    exports: [NotificationService],
})
export class NotificationsModule {}
