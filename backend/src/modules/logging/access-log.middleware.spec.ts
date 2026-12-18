import { Logger } from '@nestjs/common';
import { Request, Response } from 'express';
import { EventEmitter } from 'node:events';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AccessLogMiddleware, levelForStatus } from './access-log.middleware';
import { getRequestContext, setRequestRole } from './request-context';

interface Logged {
    level: 'log' | 'warn' | 'error' | 'debug';
    payload: Record<string, unknown>;
}

function makeRequest(overrides: Record<string, unknown> = {}): Request {
    return {
        method: 'GET',
        headers: { 'cf-connecting-ip': '203.0.113.7' },
        ip: '10.0.0.1',
        baseUrl: '',
        route: { path: '/tournaments/:code' },
        params: { code: 'AB12CD' },
        originalUrl: '/tournaments/AB12CD?token=abc',
        body: { password: 'hunter2' },
        ...overrides,
    } as unknown as Request;
}

function makeResponse(statusCode: number): Response {
    return Object.assign(new EventEmitter(), { statusCode }) as unknown as Response;
}

describe('AccessLogMiddleware', () => {
    let logged: Logged[];

    beforeEach(() => {
        logged = [];
        for (const level of ['log', 'warn', 'error', 'debug'] as const) {
            vi.spyOn(Logger.prototype, level).mockImplementation((payload: unknown) => {
                logged.push({ level, payload: payload as Record<string, unknown> });
            });
        }
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    function run(req: Request, res: Response, next: () => void = () => undefined): void {
        new AccessLogMiddleware().use(req, res, next);
        res.emit('finish');
    }

    it('logs one http.request line with the route pattern, status, ip and code', () => {
        run(makeRequest(), makeResponse(200));
        expect(logged).toHaveLength(1);
        expect(logged[0].level).toBe('log');
        expect(logged[0].payload).toMatchObject({
            event: 'http.request',
            method: 'GET',
            route: '/tournaments/:code',
            status: 200,
            ip: '203.0.113.7',
            role: 'anonyme',
            code: 'AB12CD',
        });
        expect(typeof logged[0].payload.durationMs).toBe('number');
    });

    it('reports the role set by the authentication during the request', () => {
        run(makeRequest(), makeResponse(200), () => setRequestRole('admin', 'ZZ99'));
        expect(logged[0].payload).toMatchObject({ role: 'admin', code: 'ZZ99' });
    });

    it('adds the team number once the player is identified, null otherwise', () => {
        run(makeRequest(), makeResponse(200), () => setRequestRole('joueur', 'ZZ99', 5));
        run(makeRequest(), makeResponse(200));
        expect(logged[0].payload).toMatchObject({ role: 'joueur', code: 'ZZ99', team: 5 });
        expect(logged[1].payload.team).toBeNull();
    });

    it('falls back to the sessionCode param, then null', () => {
        run(makeRequest({ params: { sessionCode: 'S1' } }), makeResponse(200));
        run(makeRequest({ params: {} }), makeResponse(200));
        expect(logged[0].payload.code).toBe('S1');
        expect(logged[1].payload.code).toBeNull();
    });

    it('logs an unmatched URL as "unmatched", never the raw path', () => {
        run(makeRequest({ route: undefined, originalUrl: '/.env?x=1' }), makeResponse(404));
        expect(logged[0].payload.route).toBe('unmatched');
        expect(JSON.stringify(logged)).not.toContain('.env');
    });

    it('never writes the body or the query string', () => {
        run(makeRequest(), makeResponse(200));
        const output = JSON.stringify(logged);
        expect(output).not.toContain('hunter2');
        expect(output).not.toContain('token');
        expect(output).not.toContain('abc');
    });

    it('opens the request context before calling next', () => {
        let seen: unknown;
        run(makeRequest(), makeResponse(200), () => {
            seen = getRequestContext();
        });
        expect(seen).toMatchObject({ ip: '203.0.113.7', role: 'anonyme' });
    });

    it('logs a 429 at warn and a 500 at error', () => {
        run(makeRequest(), makeResponse(429));
        run(makeRequest(), makeResponse(500));
        expect(logged.map((entry) => entry.level)).toEqual(['warn', 'error']);
    });

    it('logs the successful probes (health, metrics) at debug so they do not flood the logs', () => {
        run(makeRequest({ route: { path: '/health' } }), makeResponse(200));
        run(makeRequest({ route: { path: '/metrics' } }), makeResponse(200));
        run(makeRequest({ route: { path: '/health' } }), makeResponse(503));
        expect(logged.map((entry) => entry.level)).toEqual(['debug', 'debug', 'error']);
    });

    it('levelForStatus', () => {
        expect(levelForStatus(200)).toBe('info');
        expect(levelForStatus(404)).toBe('warn');
        expect(levelForStatus(401)).toBe('warn');
        expect(levelForStatus(403)).toBe('warn');
        expect(levelForStatus(429)).toBe('warn');
        expect(levelForStatus(500)).toBe('error');
    });
});
