import { Injectable, Logger, NestMiddleware } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { NextFunction, Request, Response } from 'express';
import { getClientIp } from 'src/utils/client-ip.util';
import { getRequestContext, runWithRequestContext } from './request-context';

// Probes called in a loop (the Docker healthcheck every 10 s, a metrics scraper): while they
// succeed they would be most of the log, so they are written at debug.
const PROBE_ROUTES = new Set(['/health', '/metrics']);

export function levelForStatus(status: number): 'info' | 'warn' | 'error' {
    if (status >= 500) {
        return 'error';
    }
    // A 404 is also how a wrong code or password is answered: probing must stand out.
    return status === 401 || status === 403 || status === 404 || status === 429 ? 'warn' : 'info';
}

function paramValue(req: Request, name: string): string | null {
    const value = (req.params as Record<string, unknown> | undefined)?.[name];
    return typeof value === 'string' ? value : null;
}

/**
 * Logs one line per HTTP request, once the response is sent. A middleware rather than an
 * interceptor: interceptors run after the guards, so a 429 or a guard rejection would be missed.
 * Only the matched route pattern is written, never the raw URL, the query string or the body.
 */
@Injectable()
export class AccessLogMiddleware implements NestMiddleware {
    private readonly logger = new Logger('HttpAccess');

    use(req: Request, res: Response, next: NextFunction): void {
        const startedAt = process.hrtime.bigint();
        runWithRequestContext({ requestId: randomUUID(), ip: getClientIp(req) }, () => {
            const context = getRequestContext()!;
            res.once('finish', () => {
                const durationMs = Number((process.hrtime.bigint() - startedAt) / 1_000_000n);
                const route =
                    typeof req.route?.path === 'string'
                        ? `${req.baseUrl}${req.route.path}`
                        : 'unmatched';
                const status = res.statusCode;
                const level =
                    PROBE_ROUTES.has(route) && status < 400 ? 'debug' : levelForStatus(status);
                const payload = {
                    event: 'http.request',
                    message: `${req.method} ${route} ${status} ${durationMs}ms`,
                    requestId: context.requestId,
                    method: req.method,
                    route,
                    status,
                    durationMs,
                    ip: context.ip,
                    role: context.role,
                    code: context.code ?? paramValue(req, 'code') ?? paramValue(req, 'sessionCode'),
                    team: context.code !== null ? context.team : null,
                };
                if (level === 'debug') {
                    this.logger.debug(payload);
                } else if (level === 'error') {
                    this.logger.error(payload);
                } else if (level === 'warn') {
                    this.logger.warn(payload);
                } else {
                    this.logger.log(payload);
                }
            });
            next();
        });
    }
}
