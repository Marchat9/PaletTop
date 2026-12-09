import { Team } from 'src/entities/team.entity';
import { MatchStatus } from 'src/enum/status.enum';
import { GlobalRankingEntry } from 'src/modules/tournaments/responses/ranking.dto';
import { SessionResponseDto } from 'src/modules/tournaments/responses/session.response';
import {
    SuperAdminTournamentTeamRowDto,
    TournamentProgressDto,
} from './responses/super-admin-tournament-detail.dto';

/** A played match (byes excluded) still waiting for its validation. */
function hasUnvalidatedMatch(round: SessionResponseDto): boolean {
    return round.matches.some((match) => !match.isBye && match.status !== MatchStatus.VALIDATED);
}

/** Match counts over every round, and the round the tournament is at. */
export function computeTournamentProgress(rounds: SessionResponseDto[]): TournamentProgressDto {
    const matches = rounds.flatMap((round) => round.matches);
    const played = matches.filter((match) => !match.isBye);
    const validatedMatches = played.filter(
        (match) => match.status === MatchStatus.VALIDATED,
    ).length;

    const sorted = [...rounds].sort((a, b) => a.sessionNumber - b.sessionNumber);
    const unfinished = sorted.filter(hasUnvalidatedMatch);
    const current = unfinished.at(-1) ?? sorted.at(-1);

    return {
        currentRound: current?.sessionNumber ?? null,
        totalMatches: matches.length,
        validatedMatches,
        pendingMatches: played.length - validatedMatches,
        byeMatches: matches.length - played.length,
    };
}

/** The team club first, then the clubs of its players, without duplicates or blanks. */
function teamClubs(team: Team): string[] {
    const names = [team.club, ...(team.players ?? []).map((player) => player.club?.name)];
    return [...new Set(names.filter((name): name is string => !!name))];
}

/** One row per team with its stats from the global ranking; zeros for an unranked team. */
export function buildTeamRows(
    teams: Team[],
    ranking: GlobalRankingEntry[],
): SuperAdminTournamentTeamRowDto[] {
    const byTeamId = new Map(ranking.map((entry) => [entry.teamId, entry]));
    return teams.map((team) => {
        const entry = byTeamId.get(team.id);
        return {
            id: team.id,
            number: team.number,
            name: team.name,
            code: team.code,
            players: (team.players ?? []).map((player) => player.name),
            clubs: teamClubs(team),
            played: entry?.matchesPlayed ?? 0,
            wins: entry?.wins ?? 0,
            losses: entry?.losses ?? 0,
            pointsFor: entry?.pointsFor ?? 0,
            pointsAgainst: entry?.pointsAgainst ?? 0,
            section: entry?.sectionLabel ?? null,
        };
    });
}
