import { describe, expect, it } from 'vitest';
import { JsonLogger, parseJsonFormat, parseLogLevel } from './json-logger';
import { runWithRequestContext, setRequestRole } from './request-context';

function makeLogger(level: 'error' | 'warn' | 'info' | 'debug', json: boolean) {
    const lines: string[] = [];
    const logger = new JsonLogger(level, json, (line) => lines.push(line));
    return { logger, lines };
}

describe('JsonLogger (json)', () => {
    it('writes one JSON line with level, context and message', () => {
        const { logger, lines } = makeLogger('debug', true);
        logger.log('hello', 'Ctx');
        const entry = JSON.parse(lines[0]) as Record<string, unknown>;
        expect(entry).toMatchObject({ level: 'info', context: 'Ctx', message: 'hello' });
        expect(new Date(entry.timestamp as string).toISOString()).toBe(entry.timestamp);
    });

    it('maps the Nest levels', () => {
        const { logger, lines } = makeLogger('debug', true);
        logger.verbose('v', 'C');
        logger.debug('d', 'C');
        logger.warn('w', 'C');
        logger.error('e', undefined, 'C');
        expect(lines.map((l) => (JSON.parse(l) as { level: string }).level)).toEqual([
            'debug',
            'debug',
            'warn',
            'error',
        ]);
    });

    it('spreads an event object without a message key', () => {
        const { logger, lines } = makeLogger('info', true);
        logger.log({ event: 'http.request', status: 200 }, 'HttpAccess');
        const entry = JSON.parse(lines[0]) as Record<string, unknown>;
        expect(entry).toMatchObject({ event: 'http.request', status: 200, context: 'HttpAccess' });
        expect(entry).not.toHaveProperty('message');
    });

    it('merges the request context, explicit fields win', () => {
        const { logger, lines } = makeLogger('info', true);
        runWithRequestContext({ requestId: 'r1', ip: '1.2.3.4' }, () => {
            setRequestRole('admin', 'ABC');
            logger.warn({ event: 'auth.failed', ip: '9.9.9.9' }, 'Auth');
        });
        expect(JSON.parse(lines[0])).toMatchObject({
            requestId: 'r1',
            ip: '9.9.9.9',
            role: 'admin',
            code: 'ABC',
        });
    });

    it('adds the team number next to the tournament code of the request', () => {
        const { logger, lines } = makeLogger('info', true);
        runWithRequestContext({ requestId: 'r1', ip: '1.2.3.4' }, () => {
            setRequestRole('joueur', 'ABC', 3);
            logger.log('x', 'C');
        });
        expect(JSON.parse(lines[0])).toMatchObject({ code: 'ABC', team: 3 });
    });

    it('filters by level', () => {
        const { logger, lines } = makeLogger('warn', true);
        logger.log('a', 'C');
        logger.debug('b', 'C');
        logger.warn('c', 'C');
        logger.error('d', undefined, 'C');
        expect(lines).toHaveLength(2);
    });

    it('adds the stack of an error', () => {
        const { logger, lines } = makeLogger('info', true);
        logger.error('boom', 'Error: boom\n    at x', 'Ctx');
        expect(JSON.parse(lines[0])).toMatchObject({
            context: 'Ctx',
            stack: 'Error: boom\n    at x',
        });
    });

    it('keeps the message and the stack of an Error object passed after the message', () => {
        const { logger, lines } = makeLogger('info', true);
        const failure = new Error('relation "x" does not exist');
        logger.error('Erreur lors de la récupération.', failure);

        const entry = JSON.parse(lines[0]) as Record<string, unknown>;
        expect(entry).toMatchObject({
            message: 'Erreur lors de la récupération.',
            error: 'relation "x" does not exist',
        });
        expect(entry.stack).toContain('relation "x" does not exist');
    });

    it('writes an Error object on one line in the readable format too', () => {
        const { logger, lines } = makeLogger('info', false);
        logger.error('Erreur', new Error('boom'));

        expect(lines).toHaveLength(1);
        expect(lines[0]).toContain('error=boom');
    });

    it('redacts secrets at any depth, whatever the case', () => {
        const { logger, lines } = makeLogger('info', true);
        logger.log({ event: 'x', Password: 'hunter2', nested: { token: 'abc', ok: 1 } }, 'C');
        expect(lines[0]).not.toContain('hunter2');
        expect(lines[0]).not.toContain('abc');
        expect(JSON.parse(lines[0])).toMatchObject({
            Password: '[REDACTED]',
            nested: { token: '[REDACTED]', ok: 1 },
        });
    });
});

describe('JsonLogger (pretty)', () => {
    it('writes a readable line for a message', () => {
        const { logger, lines } = makeLogger('info', false);
        logger.log('hi', 'Ctx');
        expect(lines[0]).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2} INFO {2}\[Ctx\] hi$/);
    });

    it('writes the event then key=value, skipping empty values', () => {
        const { logger, lines } = makeLogger('info', false);
        logger.warn(
            { event: 'auth.failed', scope: 'tournament', ip: '1.2.3.4', code: null },
            'Ctx',
        );
        expect(lines[0]).toMatch(
            / WARN {2}\[Ctx\] auth\.failed {2}scope=tournament ip=1\.2\.3\.4$/,
        );
    });

    it('shows the message and keeps the event in the tail', () => {
        const { logger, lines } = makeLogger('info', false);
        logger.log(
            { event: 'http.request', message: 'GET /x 200 12ms', status: 200 },
            'HttpAccess',
        );
        expect(lines[0]).toMatch(
            /\[HttpAccess\] GET \/x 200 12ms {2}event=http\.request status=200$/,
        );
    });

    it('quotes values with spaces and redacts secrets', () => {
        const { logger, lines } = makeLogger('info', false);
        logger.log({ event: 'x', reason: 'two words', password: 'hunter2' }, 'C');
        expect(lines[0]).toContain('reason="two words"');
        expect(lines[0]).toContain('password=[REDACTED]');
        expect(lines[0]).not.toContain('hunter2');
    });
});

describe('env parsing', () => {
    it('parseLogLevel', () => {
        expect(parseLogLevel('debug')).toBe('debug');
        expect(parseLogLevel('WARN')).toBe('warn');
        expect(parseLogLevel('nope')).toBe('info');
        expect(parseLogLevel(undefined)).toBe('info');
    });

    it('parseJsonFormat', () => {
        expect(parseJsonFormat('TRUE')).toBe(true);
        expect(parseJsonFormat('false')).toBe(false);
        expect(parseJsonFormat(undefined)).toBe(false);
    });
});
