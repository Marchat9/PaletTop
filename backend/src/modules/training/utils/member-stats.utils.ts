import { TrainingMatch } from 'src/entities/training-match.entity';
import { TrainingTeam } from 'src/entities/training-team.entity';
import { TrainingSessionStatus } from 'src/enum/training.enum';
import {
    MemberPeriodStats,
    TrainingDuoDto,
    TrainingFormPointDto,
    TrainingSessionLineDto,
    WinStreaks,
} from '../responses/training-member-stats.dto';
import { MemberMatch, MemberSessionResult } from './badges.utils';
import { toParisDate } from './paris-date.utils';
import { competitionRanks, rankTrainingPlayers } from './training-ranking.utils';

/** Matches needed together before a partner or an opponent is listed. */
const MIN_DUO_MATCHES = 3;

/** A session of the period the statistics are computed over. */
export interface PeriodSession {
    id: string;
    code: string;
    date: Date;
    status: TrainingSessionStatus;
}

/** The member's matches and session results, as the badges read them. */
export interface MemberHistory {
    /** Chronological, byes left out. */
    matches: MemberMatch[];
    /** Sessions in which the member is ranked, chronological. */
    sessions: MemberSessionResult[];
}

/** A non-bye match seen from the member's side. */
interface MemberSideMatch extends MemberMatch {
    /** Roster members of the opposing team. */
    opponentIds: string[];
}

/** The member's place in the leaderboard of one session. */
interface SessionStanding {
    session: PeriodSession;
    /** Null when the member is not ranked (absent). */
    rank: number | null;
    of: number;
}

/** A session in which the member is ranked. */
interface PresentStanding extends SessionStanding {
    rank: number;
}

/** Roster member met in a match, with the name to show. */
interface MetMember {
    id: string;
    name: string;
}

/** Everything the statistics are derived from, computed once. */
interface MemberAnalysis {
    matches: MemberSideMatch[];
    standings: SessionStanding[];
    names: Map<string, string>;
}

/**
 * Figures of a member over a period.
 * @param periodMatches every validated match of the period's sessions (a training bye is never
 *   validated; one would still be left out of the member's figures)
 * @param periodSessions the sessions of the period, in any order
 */
export function buildMemberStats(
    memberId: string,
    periodMatches: TrainingMatch[],
    periodSessions: PeriodSession[],
): MemberPeriodStats {
    const { matches, standings, names } = analyse(memberId, periodMatches, periodSessions);

    const wins = matches.filter((item) => item.won).length;
    const points = sum(matches.map((item) => item.scored));
    const pointsAgainst = sum(matches.map((item) => item.conceded));
    const form = standings.map((standing) => toFormPoint(standing, matches));
    const present = standings.filter(isPresent);

    return {
        sessionsPlayed: present.length,
        sessionsTotal: standings.length,
        played: matches.length,
        wins,
        losses: matches.length - wins,
        points,
        pointsAgainst,
        goalAverage: points - pointsAgainst,
        ...streaks(matches),
        form,
        partners: duos(matches, (item) => item.partnerIds, names).sort(byWinRate(-1)),
        opponents: duos(matches, (item) => item.opponentIds, names).sort(byWinRate(1)),
        history: present.map((standing) => toSessionLine(standing, matches)).reverse(),
    };
}

/** The member's matches and session results over the given sessions, for the badges. */
export function collectMemberHistory(
    memberId: string,
    matches: TrainingMatch[],
    sessions: PeriodSession[],
): MemberHistory {
    const analysis = analyse(memberId, matches, sessions);
    return {
        matches: analysis.matches.map(({ sessionId, won, scored, conceded, partnerIds }) => ({
            sessionId,
            won,
            scored,
            conceded,
            partnerIds,
        })),
        sessions: analysis.standings.filter(isPresent).map((standing) => {
            const played = analysis.matches.filter(
                (item) => item.sessionId === standing.session.id,
            );
            return {
                sessionId: standing.session.id,
                rank: standing.rank,
                played: played.length,
                losses: played.filter((item) => !item.won).length,
                closed: standing.session.status === TrainingSessionStatus.CLOSED,
            };
        }),
    };
}

function analyse(
    memberId: string,
    allMatches: TrainingMatch[],
    sessions: PeriodSession[],
): MemberAnalysis {
    const chronological = [...sessions].sort((a, b) => a.date.getTime() - b.date.getTime());
    const order = new Map(chronological.map((session, index) => [session.id, index]));
    const sorted = allMatches
        .filter((match) => order.has(match.session.id))
        .sort(
            (a, b) =>
                (order.get(a.session.id) ?? 0) - (order.get(b.session.id) ?? 0) ||
                (a.createdAt?.getTime() ?? 0) - (b.createdAt?.getTime() ?? 0),
        );

    const names = new Map<string, string>();
    const matches: MemberSideMatch[] = [];
    for (const match of sorted) {
        const side = memberSide(memberId, match, names);
        if (side) {
            matches.push(side);
        }
    }

    const standings = chronological.map((session) =>
        standingIn(
            memberId,
            session,
            sorted.filter((match) => match.session.id === session.id),
        ),
    );
    return { matches, standings, names };
}

/** The match from the member's side; null when they did not play it or it is a bye. */
function memberSide(
    memberId: string,
    match: TrainingMatch,
    names: Map<string, string>,
): MemberSideMatch | null {
    if (match.isBye || !match.teamB) {
        return null;
    }
    const inTeamA = rosterOf(match.teamA).some((met) => met.id === memberId);
    const inTeamB = rosterOf(match.teamB).some((met) => met.id === memberId);
    if (!inTeamA && !inTeamB) {
        return null;
    }
    const [own, other] = inTeamA ? [match.teamA, match.teamB] : [match.teamB, match.teamA];
    const [scored, conceded] = inTeamA
        ? [match.scoreA, match.scoreB]
        : [match.scoreB, match.scoreA];
    const remember = (met: MetMember): string => {
        names.set(met.id, met.name);
        return met.id;
    };
    return {
        sessionId: match.session.id,
        won: scored > conceded,
        scored,
        conceded,
        partnerIds: rosterOf(own)
            .filter((met) => met.id !== memberId)
            .map(remember),
        opponentIds: rosterOf(other).map(remember),
    };
}

/** Roster members of a team; guests (no member) are left out. */
function rosterOf(team: TrainingTeam): MetMember[] {
    return (team.members ?? []).flatMap((teamMember) => {
        const member = teamMember.participant.member;
        return member ? [{ id: member.id, name: member.name }] : [];
    });
}

/** The member's rank in the session leaderboard (same ranking, by participant). */
function standingIn(
    memberId: string,
    session: PeriodSession,
    matches: TrainingMatch[],
): SessionStanding {
    const ranked = rankTrainingPlayers(matches, (participant) => participant);
    const ranks = competitionRanks(ranked);
    const ownParticipants = new Set(
        matches
            .flatMap((match) => [match.teamA, match.teamB])
            .flatMap((team) => team?.members ?? [])
            .filter((teamMember) => teamMember.participant.member?.id === memberId)
            .map((teamMember) => teamMember.participant.id),
    );
    const index = ranked.findIndex((entry) => ownParticipants.has(entry.id));
    return { session, rank: index === -1 ? null : ranks[index], of: ranked.length };
}

function toFormPoint(standing: SessionStanding, matches: MemberSideMatch[]): TrainingFormPointDto {
    const played = matches.filter((item) => item.sessionId === standing.session.id);
    const wins = played.filter((item) => item.won).length;
    return {
        sessionCode: standing.session.code,
        date: toParisDate(standing.session.date),
        rank: standing.rank,
        of: standing.of,
        wins,
        losses: played.length - wins,
    };
}

function isPresent(standing: SessionStanding): standing is PresentStanding {
    return standing.rank !== null;
}

function toSessionLine(
    standing: PresentStanding,
    matches: MemberSideMatch[],
): TrainingSessionLineDto {
    const played = matches.filter((item) => item.sessionId === standing.session.id);
    const wins = played.filter((item) => item.won).length;
    const points = sum(played.map((item) => item.scored));
    return {
        sessionCode: standing.session.code,
        date: toParisDate(standing.session.date),
        played: played.length,
        wins,
        losses: played.length - wins,
        goalAverage: points - sum(played.map((item) => item.conceded)),
        points,
        rank: standing.rank,
        of: standing.of,
    };
}

/** Best and current runs of consecutive wins, over chronological matches. */
function streaks(matches: MemberMatch[]): WinStreaks {
    let bestStreak = 0;
    let currentStreak = 0;
    for (const item of matches) {
        currentStreak = item.won ? currentStreak + 1 : 0;
        bestStreak = Math.max(bestStreak, currentStreak);
    }
    return { bestStreak, currentStreak };
}

/** Matches and wins of the member with each roster member `othersOf` returns, kept from 3. */
function duos(
    matches: MemberSideMatch[],
    othersOf: (item: MemberSideMatch) => string[],
    names: Map<string, string>,
): TrainingDuoDto[] {
    const byMember = new Map<string, TrainingDuoDto>();
    for (const item of matches) {
        for (const otherId of othersOf(item)) {
            const duo = byMember.get(otherId) ?? {
                memberId: otherId,
                name: names.get(otherId) ?? '',
                played: 0,
                wins: 0,
            };
            duo.played += 1;
            duo.wins += item.won ? 1 : 0;
            byMember.set(otherId, duo);
        }
    }
    return [...byMember.values()].filter((duo) => duo.played >= MIN_DUO_MATCHES);
}

/**
 * Win rate order (`-1` best first, `1` worst first), then the most matches, then by name. Rates
 * are compared by cross-multiplication, without rounding.
 */
function byWinRate(direction: 1 | -1): (a: TrainingDuoDto, b: TrainingDuoDto) => number {
    return (a, b) =>
        direction * (a.wins * b.played - b.wins * a.played) ||
        b.played - a.played ||
        a.name.localeCompare(b.name);
}

function sum(values: number[]): number {
    return values.reduce((total, value) => total + value, 0);
}
