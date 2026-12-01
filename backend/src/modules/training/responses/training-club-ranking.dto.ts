import { TrainingClubLeaderboardEntryDto } from './training-leaderboard.dto';
import { TrainingSeasonDto } from './training-season.dto';

/** Club ranking over one season (or every session), with the seasons to pick from. */
export interface TrainingClubRankingDto {
    /** Most recent first. */
    seasons: TrainingSeasonDto[];
    /** Id of the season ranked, or `all`. */
    seasonId: string;
    /** True when the training is on automatic seasons (no manual season running). */
    automatic: boolean;
    /** Sessions of the period with at least one validated match: the ones the ranking adds up. */
    sessionCount: number;
    /** Paris day (`YYYY-MM-DD`) of the latest of those sessions, null when there is none. */
    lastSessionDate: string | null;
    entries: TrainingClubLeaderboardEntryDto[];
}
