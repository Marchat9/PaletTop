import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { initializeTransactionalContext, StorageDriver } from 'typeorm-transactional';
import { AppModule } from './app.module';
import { BackendStartedNotifier } from './modules/notifications/backend-started.notifier';
import { notifyStartupFailure } from './modules/notifications/startup-failure.notifier';
import { JsonLogger, parseJsonFormat, parseLogLevel } from './modules/logging/json-logger';
import { corsOrigin } from './utils/cors-origin.util';

const jsonLogger = new JsonLogger(
    parseLogLevel(process.env.LOG_LEVEL),
    parseJsonFormat(process.env.LOG_FORMAT_JSON),
);

async function bootstrap(): Promise<void> {
    // Must run before the app is created: @Transactional() methods rely on this context.
    initializeTransactionalContext({ storageDriver: StorageDriver.AUTO });

    const app = await NestFactory.create<NestExpressApplication>(AppModule, {
        cors: { origin: corsOrigin() },
        // Nest would otherwise exit by itself when the init fails (a migration, the database):
        // the catch below, which tells the super-admin, would never run.
        abortOnError: false,
        logger: jsonLogger,
    });

    app.useBodyParser('json', { limit: '2mb' });

    app.useGlobalPipes(
        new ValidationPipe({
            whitelist: true,
            transform: true,
            forbidNonWhitelisted: true,
        }),
    );

    await app.listen(process.env.PORT ? Number(process.env.PORT) : 3000);
    await app.get(BackendStartedNotifier).notifyStarted();
}

bootstrap().catch(async (error: unknown) => {
    // The app may not exist yet: the structured logger is set explicitly so the failure is
    // written like every other line.
    Logger.overrideLogger(jsonLogger);
    new Logger('Bootstrap').error(
        'Bootstrap error',
        error instanceof Error ? error.stack : String(error),
    );
    // Awaited before exiting, or the message would never leave.
    await notifyStartupFailure(error);
    process.exit(1);
});
