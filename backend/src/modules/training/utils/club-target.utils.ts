import { TrainingClubTargetDto } from '../responses/training-member-stats.dto';
import { TrainingClubLeaderboardEntryDto } from '../responses/training-leaderboard.dto';
import { competitionRanks } from './training-ranking.utils';

/**
 * The target of a member in a club ranking sorted best first: the nearest player ranked strictly
 * above them (a tied player is not above), or, for the first, the nearest ranked strictly below.
 * Null when the member is not ranked or has nobody else to compare with.
 */
export function clubTargetOf(
    ranking: TrainingClubLeaderboardEntryDto[],
    memberId: string,
): TrainingClubTargetDto | null {
    const index = ranking.findIndex((entry) => entry.memberId === memberId);
    if (index === -1) {
        return null;
    }
    const ranks = competitionRanks(ranking);
    const own = ranks[index];

    let targetIndex = -1;
    if (own === 1) {
        targetIndex = ranks.findIndex((rank) => rank > own);
    } else {
        // Sorted best first: the nearest better rank is the last one before the member's own.
        targetIndex = ranks.indexOf(own) - 1;
    }
    if (targetIndex === -1) {
        return null;
    }
    const target = ranking[targetIndex];
    return { rank: ranks[targetIndex], wins: target.wins, goalAverage: target.goalAverage };
}
