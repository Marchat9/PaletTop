import {
    CanActivate,
    Controller,
    Get,
    INestApplication,
    Logger,
    MiddlewareConsumer,
    Module,
    NestModule,
    Param,
    UseGuards,
} from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AccessLogMiddleware } from './access-log.middleware';

class DenyGuard implements CanActivate {
    canActivate(): boolean {
        return false;
    }
}

@Controller('tournaments')
class DemoController {
    @Get(':code')
    read(@Param('code') code: string): { code: string } {
        return { code };
    }

    @Get(':code/private')
    @UseGuards(DenyGuard)
    secret(): string {
        return 'x';
    }
}

@Module({ controllers: [DemoController] })
class DemoModule implements NestModule {
    configure(consumer: MiddlewareConsumer): void {
        consumer.apply(AccessLogMiddleware).forRoutes('*path');
    }
}

describe('AccessLogMiddleware on a real server', () => {
    let app: INestApplication;
    let baseUrl: string;
    const lines: Record<string, unknown>[] = [];

    beforeAll(async () => {
        app = await NestFactory.create(DemoModule, { logger: false });
        await app.listen(0);
        baseUrl = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}`;
    }, 60_000);

    afterAll(async () => {
        await app.close();
    });

    beforeEach(() => {
        lines.length = 0;
        for (const level of ['log', 'warn', 'error'] as const) {
            vi.spyOn(Logger.prototype, level).mockImplementation((payload: unknown) => {
                lines.push({ level, ...(payload as Record<string, unknown>) });
            });
        }
    });

    async function waitForLine(): Promise<void> {
        await vi.waitFor(() => expect(lines.length).toBeGreaterThan(0));
    }

    it('logs a matched route with its pattern, status and code', async () => {
        await fetch(`${baseUrl}/tournaments/AB12CD?token=abc`, {
            headers: { 'cf-connecting-ip': '203.0.113.7' },
        });
        await waitForLine();
        expect(lines[0]).toMatchObject({
            event: 'http.request',
            route: '/tournaments/:code',
            status: 200,
            ip: '203.0.113.7',
            code: 'AB12CD',
        });
        expect(JSON.stringify(lines)).not.toContain('token');
    });

    it('still logs a request rejected by a guard', async () => {
        await fetch(`${baseUrl}/tournaments/AB12CD/private`);
        await waitForLine();
        expect(lines[0]).toMatchObject({ status: 403, level: 'warn' });
    });

    it('logs an unknown URL as unmatched', async () => {
        await fetch(`${baseUrl}/.env`);
        await waitForLine();
        expect(lines[0]).toMatchObject({ route: 'unmatched', status: 404 });
        expect(JSON.stringify(lines)).not.toContain('.env');
    });
});
