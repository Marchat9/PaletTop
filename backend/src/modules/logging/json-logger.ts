import { LoggerService } from '@nestjs/common';
import { getRequestContext } from './request-context';

export type LogLevelName = 'error' | 'warn' | 'info' | 'debug';

const LEVEL_RANK: Record<LogLevelName, number> = { error: 0, warn: 1, info: 2, debug: 3 };
const SECRET_KEYS = new Set(['password', 'token', 'authorization', 'cookie', 'secret']);
const REDACTED = '[REDACTED]';

export function parseLogLevel(raw: string | undefined): LogLevelName {
    const level = raw?.trim().toLowerCase();
    return level === 'error' || level === 'warn' || level === 'info' || level === 'debug'
        ? level
        : 'info';
}

export function parseJsonFormat(raw: string | undefined): boolean {
    return raw?.trim().toLowerCase() === 'true';
}

type Fields = Record<string, unknown>;

function redact(value: unknown): unknown {
    if (Array.isArray(value)) {
        return value.map(redact);
    }
    if (value !== null && typeof value === 'object') {
        return Object.fromEntries(
            Object.entries(value).map(([key, nested]) => [
                key,
                SECRET_KEYS.has(key.toLowerCase()) ? REDACTED : redact(nested),
            ]),
        );
    }
    return value;
}

function pad2(value: number): string {
    return String(value).padStart(2, '0');
}

// Server local time (the TZ of the container), the one a person reading `docker logs` expects.
function prettyDate(date: Date): string {
    const day = `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
    return `${day} ${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}`;
}

function prettyValue(value: unknown): string {
    const text = typeof value === 'string' ? value : JSON.stringify(value);
    return /[\s"=]/.test(text) ? JSON.stringify(text) : text;
}

/**
 * One line per call on stdout: JSON (for Loki) or a readable `date LEVEL [context] text key=value`
 * line (for `docker logs`). Both carry the same fields, the request context (ip, role, code...)
 * is merged into every line written during a request, and secrets are redacted before writing.
 */
export class JsonLogger implements LoggerService {
    constructor(
        private readonly level: LogLevelName,
        private readonly json: boolean,
        private readonly write: (line: string) => void = (line) => {
            process.stdout.write(`${line}\n`);
        },
    ) {}

    log(message: unknown, ...optionalParams: unknown[]): void {
        this.print('info', message, optionalParams);
    }

    error(message: unknown, ...optionalParams: unknown[]): void {
        this.print('error', message, optionalParams);
    }

    warn(message: unknown, ...optionalParams: unknown[]): void {
        this.print('warn', message, optionalParams);
    }

    debug(message: unknown, ...optionalParams: unknown[]): void {
        this.print('debug', message, optionalParams);
    }

    verbose(message: unknown, ...optionalParams: unknown[]): void {
        this.print('debug', message, optionalParams);
    }

    fatal(message: unknown, ...optionalParams: unknown[]): void {
        this.print('error', message, optionalParams);
    }

    private print(level: LogLevelName, message: unknown, params: unknown[]): void {
        if (LEVEL_RANK[level] > LEVEL_RANK[this.level]) {
            return;
        }
        const strings = params.filter((param): param is string => typeof param === 'string');
        const context = strings.length > 0 ? strings[strings.length - 1] : undefined;
        const failure = params.find((param): param is Error => param instanceof Error);
        const stack =
            level === 'error' && strings.length > 1 ? strings[0] : (failure?.stack ?? undefined);

        const request = getRequestContext();
        const fields: Fields = {
            ...(request
                ? {
                      requestId: request.requestId,
                      ip: request.ip,
                      role: request.role,
                      code: request.code,
                      team: request.team,
                  }
                : {}),
            ...(message !== null && typeof message === 'object'
                ? (message as Fields)
                : { message: typeof message === 'string' ? message : String(message) }),
            ...(failure ? { error: failure.message } : {}),
            ...(stack ? { stack } : {}),
        };
        const safe = redact(fields) as Fields;
        const now = new Date();
        this.write(
            this.json
                ? JSON.stringify({ timestamp: now.toISOString(), level, context, ...safe })
                : this.pretty(now, level, context, safe),
        );
    }

    private pretty(date: Date, level: LogLevelName, context: string | undefined, fields: Fields) {
        const { message, event, ...rest } = fields;
        const text = typeof message === 'string' ? message : typeof event === 'string' ? event : '';
        const tail: Fields =
            typeof message === 'string' && event !== undefined ? { event, ...rest } : rest;
        const pairs = Object.entries(tail)
            .filter(([, value]) => value !== null && value !== undefined)
            .map(([key, value]) => `${key}=${prettyValue(value)}`);
        const head = `${prettyDate(date)} ${level.toUpperCase().padEnd(5)} [${context ?? 'App'}] ${text}`;
        return pairs.length > 0 ? `${head}  ${pairs.join(' ')}` : head;
    }
}
