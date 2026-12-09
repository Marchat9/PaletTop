import { TournamentMatch } from 'src/entities/tounament-match.entity';
import { isByeWin } from '../utils/ranking-calculation.utils';

export interface MatchHistoryDto {
    matchId: string;
    sessionNumber: number;
    teamNumber: number;
    teamName: string | null;
    teamScore: number;
    /** Null for a bye. */
    opponentNumber: number | null;
    opponentName: string | null;
    opponentScore: number;
    outcome: 'win' | 'draw' | 'loss' | 'bye';
    /** For a bye: worth one win (shown as an exempt win). */
    byeWin: boolean;
}

export function toMatchHistoryDto(match: TournamentMatch, teamId: string): MatchHistoryDto {
    const isTeamA = match.teamA.id === teamId;
    const team = isTeamA ? match.teamA : match.teamB!;
    const teamScore = isTeamA ? match.scoreA : match.scoreB;

    if (match.isBye) {
        return {
            matchId: match.id,
            sessionNumber: match.sessionNumber!,
            teamNumber: team.number,
            teamName: team.name,
            teamScore,
            opponentNumber: null,
            opponentName: null,
            opponentScore: 0,
            outcome: 'bye',
            byeWin: isByeWin(match),
        };
    }

    const opponent = isTeamA ? match.teamB! : match.teamA;
    const opponentScore = isTeamA ? match.scoreB : match.scoreA;
    const outcome: 'win' | 'draw' | 'loss' | 'bye' =
        teamScore > opponentScore ? 'win' : teamScore < opponentScore ? 'loss' : 'draw';

    return {
        matchId: match.id,
        sessionNumber: match.sessionNumber!,
        teamNumber: team.number,
        teamName: team.name,
        teamScore,
        opponentNumber: opponent.number,
        opponentName: opponent.name,
        opponentScore,
        outcome,
        byeWin: false,
    };
}
