import { registerAs } from '@nestjs/config';
import { parseNumber } from 'src/config/config.utils';

export interface RankingConfig {
    /** Quiet period (ms) before broadcasting the ranking when validations are rare. */
    debounceMs: number;
    /** Quiet period (ms) during a burst of validations. */
    burstDebounceMs: number;
    /** Window (ms) over which validations are counted to detect a burst. */
    burstWindowMs: number;
    /** Number of validations within the window from which it is a burst. */
    burstThreshold: number;
    /** Longest (ms) a pending broadcast can be pushed back by newer validations. */
    maxWaitMs: number;
}

/**
 * Tournament ranking broadcast: the ranking is recomputed and pushed to every phone once the
 * validations settle. All variables are optional; a value that is not a positive number falls
 * back to its default.
 */
export default registerAs('ranking', (): RankingConfig => ({
    debounceMs: parseNumber(process.env.RANKING_DEBOUNCE_MS, 500, true),
    burstDebounceMs: parseNumber(process.env.RANKING_BURST_DEBOUNCE_MS, 2_000, true),
    burstWindowMs: parseNumber(process.env.RANKING_BURST_WINDOW_MS, 5_000, true),
    burstThreshold: parseNumber(process.env.RANKING_BURST_THRESHOLD, 5, true),
    maxWaitMs: parseNumber(process.env.RANKING_MAX_WAIT_MS, 5_000, true),
}));
