import { describe, expect, it } from 'vitest';
import { getRequestContext, runWithRequestContext, setRequestRole } from './request-context';

describe('request context', () => {
    it('starts anonymous with the given ids', () => {
        runWithRequestContext({ requestId: 'r1', ip: '1.2.3.4' }, () => {
            expect(getRequestContext()).toEqual({
                requestId: 'r1',
                ip: '1.2.3.4',
                role: 'anonyme',
                code: null,
                team: null,
            });
        });
    });

    it('keeps the role set by the authentication across awaits', async () => {
        await runWithRequestContext({ requestId: 'r1', ip: '1.2.3.4' }, async () => {
            setRequestRole('admin', 'ABC');
            await Promise.resolve();
            expect(getRequestContext()).toMatchObject({ role: 'admin', code: 'ABC' });
        });
    });

    it('does not leak the role between concurrent requests', async () => {
        const first = runWithRequestContext({ requestId: 'a', ip: '1.1.1.1' }, async () => {
            setRequestRole('admin', 'A');
            await new Promise((resolve) => setTimeout(resolve, 5));
            return getRequestContext()?.role;
        });
        const second = runWithRequestContext({ requestId: 'b', ip: '2.2.2.2' }, async () => {
            await new Promise((resolve) => setTimeout(resolve, 1));
            return getRequestContext()?.role;
        });
        expect(await first).toBe('admin');
        expect(await second).toBe('anonyme');
    });

    it('ignores setRequestRole outside a request', () => {
        expect(() => setRequestRole('admin', 'ABC')).not.toThrow();
        expect(getRequestContext()).toBeUndefined();
    });

    it('records the team number only together with a tournament code', () => {
        runWithRequestContext({ requestId: 'r1', ip: '1.2.3.4' }, () => {
            setRequestRole('joueur', undefined, 3);
            expect(getRequestContext()?.team).toBeNull();
            setRequestRole('joueur', 'ABC', 3);
            expect(getRequestContext()).toMatchObject({ code: 'ABC', team: 3 });
        });
    });
});
