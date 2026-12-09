import { MatchesSession } from 'src/entities/matches-session.entity';
import { TournamentMatch } from 'src/entities/tounament-match.entity';
import { groupLabel, groupOrderOrNull } from '../strategies/structured/plan/group-keys';
import { TeamRefDto, toTeamRefDto } from './team-ref.dto';

export interface MatchGroupDto {
    order: number;
    name: string;
    /** French label shown as the group title. */
    label: string;
}

export interface SessionMatchResponseDto {
    id: string;
    status: string;
    isBye: boolean;
    /** A bye worth one win (shown as an exempt win). */
    byeWin: boolean;
    scoreA: number;
    scoreB: number;
    /** Points to win this match when they differ from the tournament's `pointsPerGame`. */
    targetScore: number | null;
    plateNumber: number | null;
    sessionNumber: number | null;
    poolNumber: number | null;
    // No team code: it is the team's credential, and this DTO is public (spectators).
    teamA: TeamRefDto;
    teamB: TeamRefDto | null;
    group: MatchGroupDto | null;
    startedAt: Date | null;
    finishedAt: Date | null;
    duration: number | null;
}

export interface SessionResponseDto {
    id: string;
    sessionNumber: number;
    status: string;
    /** Random draw or fixed rotation: once closed, the admin may still correct its scores. */
    isDrawnRound: boolean;
    matches: SessionMatchResponseDto[];
}

function toMatchGroup(poolName: string | null | undefined): MatchGroupDto | null {
    if (!poolName) return null;
    const order = groupOrderOrNull(poolName);
    const label = groupLabel(poolName);
    if (order === null || label === null) return null;
    return { order, name: poolName, label };
}

export function toSessionMatchResponseDto(match: TournamentMatch): SessionMatchResponseDto {
    return {
        id: match.id,
        status: match.status,
        isBye: match.isBye,
        byeWin: !!match.byeWin,
        scoreA: match.scoreA,
        scoreB: match.scoreB,
        targetScore: match.targetScore ?? null,
        plateNumber: match.plateNumber ?? null,
        sessionNumber: match.sessionNumber ?? null,
        poolNumber: match.pool?.poolNumber ?? null,
        teamA: toTeamRefDto(match.teamA),
        teamB: match.teamB ? toTeamRefDto(match.teamB) : null,
        group: toMatchGroup(match.pool?.name),
        startedAt: match.startedAt ?? null,
        finishedAt: match.finishedAt ?? null,
        duration: match.duration ?? null,
    };
}

export function toSessionResponseDto(
    session: MatchesSession,
    isDrawnRound: boolean,
): SessionResponseDto {
    return {
        id: session.id,
        sessionNumber: session.sessionNumber,
        status: session.status,
        isDrawnRound,
        matches: (session.matches ?? []).map(toSessionMatchResponseDto),
    };
}
