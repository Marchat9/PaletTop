import { TrainingClubLeaderboardEntryDto } from '../responses/training-leaderboard.dto';
import { HistoryMatch } from './history-match.types';
import { toParisDate } from './paris-date.utils';
import { rankTrainingPlayers } from './training-ranking.utils';

/** A club ranking and the sessions it adds up (those with a validated match). */
export interface ClubRankingFigures {
    entries: TrainingClubLeaderboardEntryDto[];
    sessionCount: number;
    /** Paris day of the latest of those sessions, null when there is none. */
    lastSessionDate: string | null;
}

/** Club ranking of the given validated matches, results credited to the roster members. */
export function buildClubRanking(matches: HistoryMatch[]): ClubRankingFigures {
    const sessionsByMember = sessionsPlayedByMember(matches);
    // Credited to the roster member, so that their sessions add up; a guest has none.
    const entries = rankTrainingPlayers(matches, (participant) => participant.member).map(
        ({ id, ...entry }) => ({
            memberId: id,
            ...entry,
            sessionsPlayed: sessionsByMember.get(id)?.size ?? 0,
        }),
    );
    const sessions = new Map(
        matches.filter((match) => match.session).map((match) => [match.session.id, match.session]),
    );
    const lastSessionDate =
        [...sessions.values()]
            .map((session) => toParisDate(session.date))
            .sort()
            .at(-1) ?? null;
    return { entries, sessionCount: sessions.size, lastSessionDate };
}

/** Distinct sessions in which each roster member played at least one of these matches. */
function sessionsPlayedByMember(matches: HistoryMatch[]): Map<string, Set<string>> {
    const sessions = new Map<string, Set<string>>();
    for (const match of matches) {
        const sessionId = match.session?.id;
        if (!sessionId) continue;
        const teams = match.teamB ? [match.teamA, match.teamB] : [match.teamA];
        for (const teamMember of teams.flatMap((team) => team.members ?? [])) {
            const memberId = teamMember.participant.member?.id;
            if (!memberId) continue;
            const played = sessions.get(memberId) ?? new Set<string>();
            played.add(sessionId);
            sessions.set(memberId, played);
        }
    }
    return sessions;
}
