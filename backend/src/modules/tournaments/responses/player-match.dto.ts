import { TournamentMatch } from 'src/entities/tounament-match.entity';
import { MatchStatus } from 'src/enum/status.enum';
import { TeamRefDto, toTeamRefDto } from './team-ref.dto';

export interface PlayerMatchDto {
    id: string;
    status: MatchStatus;
    isBye: boolean;
    /** A bye worth one win (shown as an exempt win). */
    byeWin: boolean;
    scoreA: number;
    scoreB: number;
    /** Points to win this match when they differ from the tournament's `pointsPerGame`. */
    targetScore: number | null;
    plateNumber: number | null;
    teamA: TeamRefDto;
    teamB: TeamRefDto | null;
    startedAt: string | null;
    finishedAt: string | null;
    duration: number | null;
    session: { id: string; sessionNumber: number };
}

export function toPlayerMatchDto(match: TournamentMatch): PlayerMatchDto {
    return {
        id: match.id,
        status: match.status,
        isBye: match.isBye,
        byeWin: !!match.byeWin,
        scoreA: match.scoreA,
        scoreB: match.scoreB,
        targetScore: match.targetScore ?? null,
        plateNumber: match.plateNumber,
        teamA: toTeamRefDto(match.teamA),
        teamB: match.teamB ? toTeamRefDto(match.teamB) : null,
        startedAt: match.startedAt?.toISOString() ?? null,
        finishedAt: match.finishedAt?.toISOString() ?? null,
        duration: match.duration,
        session: { id: match.session!.id, sessionNumber: match.sessionNumber! },
    };
}
