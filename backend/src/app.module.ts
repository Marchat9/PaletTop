import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { addTransactionalDataSource, deleteDataSourceByName } from 'typeorm-transactional';
import { DataSource } from 'typeorm';
import { HttpThrottlerGuard } from './utils/http-throttler.guard';
import { AccessLogMiddleware } from './modules/logging/access-log.middleware';
import { getTypeOrmConfig } from './database/typeorm.config';
import { DevBddExtensionsInitializer } from './database/dev-bdd-extensions.initializer';
import superAdminConfig from './config/super-admin.config';
import { AppSettingsModule } from './modules/app-settings/app-settings.module';
import { TournamentsModule } from './modules/tournaments/tournaments.module';
import { RealtimeModule } from './modules/realtime/realtime.module';
import { CleanupModule } from './modules/cleanup/cleanup.module';
import { SuperAdminModule } from './modules/super-admin/super-admin.module';
import { HealthModule } from './modules/health/health.module';
import { TrainingModule } from './modules/training/training.module';
import { AdminPasswordModule } from './modules/admin-password/admin-password.module';
import { NotificationsModule } from './modules/notifications/notifications.module';

@Module({
    imports: [
        ConfigModule.forRoot({
            isGlobal: true,
            load: [superAdminConfig],
        }),
        AdminPasswordModule,
        TypeOrmModule.forRootAsync({
            useFactory: getTypeOrmConfig,
            // Registers the data source so @Transactional() methods share one transaction. Nest calls
            // the factory again to retry a failed connection or migration: the previous attempt's
            // registration is dropped first, or the retry would fail with « already added » and
            // hide the real error.
            dataSourceFactory: async (options) => {
                deleteDataSourceByName('default');
                return addTransactionalDataSource(new DataSource(options!));
            },
        }),
        ScheduleModule.forRoot(),
        // Only a floor against automated hammering (e.g. guessing 4-digit participant codes): the
        // limit is set well above what a room full of players and one admin can produce, so normal
        // use never hits it. Both bounds are env-tunable if a very large session ever needs more.
        ThrottlerModule.forRoot([
            {
                ttl: Number(process.env.THROTTLE_TTL_MS ?? 60_000),
                limit: Number(process.env.THROTTLE_LIMIT ?? 300),
            },
        ]),
        AppSettingsModule,
        NotificationsModule,
        TournamentsModule,
        RealtimeModule,
        CleanupModule,
        SuperAdminModule,
        HealthModule,
        TrainingModule,
    ],
    providers: [{ provide: APP_GUARD, useClass: HttpThrottlerGuard }, DevBddExtensionsInitializer],
})
export class AppModule implements NestModule {
    configure(consumer: MiddlewareConsumer): void {
        consumer.apply(AccessLogMiddleware).forRoutes('*path');
    }
}
