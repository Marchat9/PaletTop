import { Injectable, Logger } from '@nestjs/common';
import { ClubRankingFigures } from '../utils/club-ranking.utils';
import { TrainingSeason } from '../utils/season.utils';

/** How long a ranking is served at most, whatever happens: a safety net for a missed invalidation. */
export const CLUB_RANKING_TTL_MS = 5 * 60 * 1000;

/** Rankings kept at most: the oldest one goes first. */
const MAX_ENTRIES = 200;

interface CacheEntry {
    trainingId: string;
    figures: ClubRankingFigures;
    expiresAt: number;
}

/**
 * In-memory cache of the club ranking per (club, season). The ranking only moves when a match is
 * validated or reopened, a score is corrected, a session is closed or deleted, a member is added,
 * renamed or removed, or the seasons change: those places call `invalidate`. One Node process
 * today, so a local cache is enough; with several workers each would need to be told.
 *
 * A reader takes a `ticket` BEFORE reading the database and hands it back to `set`: if an
 * invalidation happened in between, the value read may already be stale and is not stored.
 */
@Injectable()
export class TrainingClubRankingCache {
    private readonly logger = new Logger(TrainingClubRankingCache.name);
    private readonly entries = new Map<string, CacheEntry>();
    private readonly trainingInvalidatedAt = new Map<string, number>();
    private allInvalidatedAt = 0;
    private clock = 0;

    get(trainingId: string, season: TrainingSeason | null): ClubRankingFigures | null {
        const key = keyOf(trainingId, season);
        const entry = this.entries.get(key);
        if (!entry) {
            return null;
        }
        if (entry.expiresAt <= Date.now()) {
            this.entries.delete(key);
            return null;
        }
        return entry.figures;
    }

    /** To take before reading the data a value is computed from. */
    ticket(): number {
        return this.clock;
    }

    set(
        trainingId: string,
        season: TrainingSeason | null,
        figures: ClubRankingFigures,
        ticket: number,
    ): void {
        const invalidatedAt = Math.max(
            this.allInvalidatedAt,
            this.trainingInvalidatedAt.get(trainingId) ?? 0,
        );
        if (invalidatedAt > ticket) {
            return;
        }
        const key = keyOf(trainingId, season);
        // Re-inserted last: the map iterates in insertion order, the oldest is the first.
        this.entries.delete(key);
        this.entries.set(key, { trainingId, figures, expiresAt: Date.now() + CLUB_RANKING_TTL_MS });
        if (this.entries.size > MAX_ENTRIES) {
            const oldest = this.entries.keys().next().value;
            if (oldest !== undefined) {
                this.entries.delete(oldest);
            }
        }
    }

    /** Drops the rankings of a club, or of every club when its id is unknown. */
    invalidate(trainingId?: string | null): void {
        this.clock += 1;
        if (!trainingId) {
            this.allInvalidatedAt = this.clock;
            this.entries.clear();
            this.trainingInvalidatedAt.clear();
            this.logger.debug('Club rankings invalidated (every club)');
            return;
        }
        this.trainingInvalidatedAt.set(trainingId, this.clock);
        for (const [key, entry] of this.entries) {
            if (entry.trainingId === trainingId) {
                this.entries.delete(key);
            }
        }
        this.logger.debug(`Club rankings invalidated (training ${trainingId})`);
    }
}

function keyOf(trainingId: string, season: TrainingSeason | null): string {
    return `${trainingId}|${season?.from ?? ''}|${season?.to ?? ''}`;
}
