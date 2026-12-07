import { Global, Module } from '@nestjs/common';
import { readTelegramConfig } from 'src/config/telegram.config';
import { BackendStartedNotifier } from './backend-started.notifier';
import { QueuedChannel } from './channels/queued.channel';
import { TelegramChannel } from './channels/telegram.channel';
import { NOTIFICATION_CHANNELS, NotificationChannel } from './notification-channel';
import { DEFAULT_NOTIFICATION_POLICIES, NOTIFICATION_POLICIES } from './notification-policy';
import { NotificationService } from './notification.service';

/**
 * Global: any service can publish a notification. To add a channel, list it in the factory, behind
 * a `QueuedChannel` so that a busy or unreachable service does not lose messages.
 */
@Global()
@Module({
    providers: [
        NotificationService,
        BackendStartedNotifier,
        {
            provide: NOTIFICATION_CHANNELS,
            useFactory: (): NotificationChannel[] => [
                new QueuedChannel(new TelegramChannel(readTelegramConfig(process.env))),
            ],
        },
        { provide: NOTIFICATION_POLICIES, useValue: DEFAULT_NOTIFICATION_POLICIES },
    ],
    exports: [NotificationService],
})
export class NotificationsModule {}
