import { describe, expect, it } from 'vitest';
import { getClientIp, getSocketIp, resolveClientIp } from './client-ip.util';

describe('resolveClientIp', () => {
    it('uses CF-Connecting-IP when present', () => {
        expect(resolveClientIp('1.2.3.4', '10.0.0.1')).toBe('1.2.3.4');
    });

    it('falls back to fallbackIp when CF-Connecting-IP is absent', () => {
        expect(resolveClientIp(undefined, '10.0.0.1')).toBe('10.0.0.1');
    });

    it('falls back to fallbackIp when CF-Connecting-IP is blank', () => {
        expect(resolveClientIp('   ', '10.0.0.1')).toBe('10.0.0.1');
    });

    it('treats a duplicated header (array value) as untrusted and falls back', () => {
        expect(resolveClientIp(['1.2.3.4', '5.6.7.8'], '10.0.0.1')).toBe('10.0.0.1');
    });

    it("returns 'unknown' when both CF-Connecting-IP and fallbackIp are absent", () => {
        expect(resolveClientIp(undefined, undefined)).toBe('unknown');
    });

    it('trims surrounding whitespace from CF-Connecting-IP', () => {
        expect(resolveClientIp('  1.2.3.4  ', '10.0.0.1')).toBe('1.2.3.4');
    });
});

describe('getClientIp', () => {
    it('reads the IP the edge network sets on the request', () => {
        expect(getClientIp({ headers: { 'cf-connecting-ip': '1.2.3.4' }, ip: '10.0.0.1' })).toBe(
            '1.2.3.4',
        );
    });

    it('falls back to the connection IP without the header', () => {
        expect(getClientIp({ headers: {}, ip: '10.0.0.1' })).toBe('10.0.0.1');
    });
});

describe('getSocketIp', () => {
    it('prefers the edge network header of the handshake', () => {
        const client = {
            handshake: { headers: { 'cf-connecting-ip': '203.0.113.7' }, address: '10.0.0.1' },
        };
        expect(getSocketIp(client as never)).toBe('203.0.113.7');
    });

    it('falls back to the handshake address, then to unknown', () => {
        expect(getSocketIp({ handshake: { headers: {}, address: '10.0.0.1' } } as never)).toBe(
            '10.0.0.1',
        );
        expect(getSocketIp({} as never)).toBe('unknown');
    });
});
