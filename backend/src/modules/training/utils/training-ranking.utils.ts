import { TrainingMatch } from 'src/entities/training-match.entity';
import { TrainingParticipant } from 'src/entities/training-participant.entity';
import { TrainingTeam } from 'src/entities/training-team.entity';

/** Who a leaderboard line is for: a session participant, or a club roster member. */
export interface RankedPlayer {
    id: string;
    name: string;
}

/** What a training leaderboard line is ranked on: wins, then goal-average, then points. */
export interface RankingFigures {
    wins: number;
    points: number;
    /** Points scored minus points conceded. */
    goalAverage: number;
}

export interface RankedEntry extends RankedPlayer, RankingFigures {
    losses: number;
    pointsAgainst: number;
}

/**
 * Wins, losses, points scored and conceded of validated matches, credited to whoever
 * `creditedTo` returns for each player (none: not ranked), sorted by wins, then goal-average,
 * then points scored. Training byes never reach this ranking: they cannot be scored, so they are
 * never validated. The branch for a match without an opposing team is only defensive.
 *
 * Aggregates over ALL members of the team as it was at match time (no leftAt filter): a fixed
 * team dissolved after this match keeps that match in the credit history of its former members,
 * per the "leaderboard by participant" product decision.
 */
export function rankTrainingPlayers(
    matches: TrainingMatch[],
    creditedTo: (participant: TrainingParticipant) => RankedPlayer | null | undefined,
): RankedEntry[] {
    const totals = new Map<string, RankedEntry>();
    const creditTeam = (
        team: TrainingTeam,
        score: number,
        won: boolean,
        conceded: number | null,
    ) => {
        for (const teamMember of team.members ?? []) {
            const player = creditedTo(teamMember.participant);
            if (!player) {
                continue;
            }
            const entry = totals.get(player.id) ?? {
                id: player.id,
                name: player.name,
                wins: 0,
                losses: 0,
                points: 0,
                pointsAgainst: 0,
                goalAverage: 0,
            };
            entry.wins += won ? 1 : 0;
            entry.points += score;
            if (conceded !== null) {
                entry.losses += won ? 0 : 1;
                entry.pointsAgainst += conceded;
            }
            entry.goalAverage = entry.points - entry.pointsAgainst;
            totals.set(player.id, entry);
        }
    };
    for (const match of matches) {
        const won = match.scoreA > match.scoreB;
        if (!match.teamB) {
            creditTeam(match.teamA, match.scoreA, won, null);
            continue;
        }
        creditTeam(match.teamA, match.scoreA, won, match.scoreB);
        creditTeam(match.teamB, match.scoreB, match.scoreB > match.scoreA, match.scoreA);
    }
    return [...totals.values()].sort(compareRankingFigures);
}

/** Leaderboard order: wins, then goal-average, then points scored (all descending). */
export function compareRankingFigures(a: RankingFigures, b: RankingFigures): number {
    return b.wins - a.wins || b.goalAverage - a.goalAverage || b.points - a.points;
}

/**
 * Competition ranks of a list already sorted with `compareRankingFigures`: a line tied with the
 * previous one on every criterion shares its rank, the next one skips (1, 1, 3).
 */
export function competitionRanks(sorted: RankingFigures[]): number[] {
    const ranks: number[] = [];
    sorted.forEach((entry, index) => {
        const tied = index > 0 && compareRankingFigures(sorted[index - 1], entry) === 0;
        ranks.push(tied ? ranks[index - 1] : index + 1);
    });
    return ranks;
}
