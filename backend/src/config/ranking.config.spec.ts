import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import rankingConfig from './ranking.config';

describe('rankingConfig', () => {
    const originalEnv = { ...process.env };

    beforeEach(() => {
        delete process.env.RANKING_DEBOUNCE_MS;
        delete process.env.RANKING_BURST_DEBOUNCE_MS;
        delete process.env.RANKING_BURST_WINDOW_MS;
        delete process.env.RANKING_BURST_THRESHOLD;
        delete process.env.RANKING_MAX_WAIT_MS;
    });

    afterEach(() => {
        process.env = { ...originalEnv };
    });

    it('uses the defaults when nothing is set', () => {
        expect(rankingConfig()).toEqual({
            debounceMs: 500,
            burstDebounceMs: 2_000,
            burstWindowMs: 5_000,
            burstThreshold: 5,
            maxWaitMs: 5_000,
        });
    });

    it('reads every value from its environment variable', () => {
        process.env.RANKING_DEBOUNCE_MS = '100';
        process.env.RANKING_BURST_DEBOUNCE_MS = '3000';
        process.env.RANKING_BURST_WINDOW_MS = '8000';
        process.env.RANKING_BURST_THRESHOLD = '10';
        process.env.RANKING_MAX_WAIT_MS = '9000';

        expect(rankingConfig()).toEqual({
            debounceMs: 100,
            burstDebounceMs: 3_000,
            burstWindowMs: 8_000,
            burstThreshold: 10,
            maxWaitMs: 9_000,
        });
    });

    it('falls back to the default on a value that is not a positive number', () => {
        process.env.RANKING_DEBOUNCE_MS = 'fast';
        process.env.RANKING_BURST_DEBOUNCE_MS = '0';
        process.env.RANKING_BURST_WINDOW_MS = '-1';
        process.env.RANKING_BURST_THRESHOLD = '';

        expect(rankingConfig()).toMatchObject({
            debounceMs: 500,
            burstDebounceMs: 2_000,
            burstWindowMs: 5_000,
            burstThreshold: 5,
        });
    });
});
