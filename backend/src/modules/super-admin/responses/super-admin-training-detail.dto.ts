import { TrainingMember } from 'src/entities/training-member.entity';
import { TrainingSessionClosedBy, TrainingSessionStatus } from 'src/enum/training.enum';
import {
    TrainingMemberStatsRow,
    TrainingSessionStatsRow,
} from 'src/modules/training/repositories/training-session.repository';
import {
    TrainingClubLeaderboardEntryDto,
    TrainingLeaderboardEntryDto,
} from 'src/modules/training/responses/training-leaderboard.dto';
import { TrainingRoundDto } from 'src/modules/training/responses/training-round.dto';
import { TrainingSessionPublicDto } from 'src/modules/training/responses/training-session.dto';
import { statusAfterRestore } from 'src/modules/training/utils/round-status.utils';

/** One session of a training, as listed by the super-admin. */
export interface SuperAdminTrainingSessionRowDto {
    id: string;
    code: string;
    date: string;
    status: TrainingSessionStatus;
    closedAt: string | null;
    closedBy: TrainingSessionClosedBy | null;
    participantsCount: number;
    roundsCount: number;
    /** Validated matches, byes excluded. */
    validatedMatchesCount: number;
    lastActivityAt: string | null;
    /** Status a restore would give back to a cancelled session; null when not cancelled. */
    restoreStatus: TrainingSessionStatus | null;
}

/** One roster member, with what they did in the non-cancelled sessions. */
export interface SuperAdminTrainingMemberRowDto {
    id: string;
    name: string;
    /** The member who runs the group. */
    isAdmin: boolean;
    createdAt: string;
    /** Sessions the member checked in to. */
    sessionsPlayed: number;
    /** Sessions held since the member joined (and any they checked in to before). */
    sessionsSinceJoined: number;
    /** Validated matches played, byes excluded. */
    matchesPlayed: number;
    lastSessionDate: string | null;
}

/** "Overview" tab of the super-admin training page. */
export interface SuperAdminTrainingOverviewDto {
    id: string;
    code: string;
    name: string;
    description?: string;
    createdAt: string;
    membersCount: number;
    /** Sessions not cancelled. */
    sessionsCount: number;
    /** Cancelled sessions, still listed in the sessions history. */
    cancelledSessionsCount: number;
    /** Validated matches (byes excluded) of the sessions not cancelled. */
    validatedMatchesCount: number;
    /** The most recent open session; null when none is open. */
    openSession: SuperAdminTrainingSessionRowDto | null;
    /** The five most recent sessions, cancelled ones included. */
    recentSessions: SuperAdminTrainingSessionRowDto[];
}

/** Whether the auto-close job would close an open session, by the job's own rules. */
export interface SuperAdminTrainingSessionAutoCloseDto {
    /** The job is switched on in the app settings. */
    enabled: boolean;
    idleHours: number;
    /** Instant from which the session counts as idle: its last activity plus the idle delay. */
    eligibleFrom: string;
    /** The idle delay is over. */
    idleElapsed: boolean;
    /** Round whose begun or unvalidated match keeps the session open once idle; null when none. */
    blockedByRound: number | null;
    /** Round closed along with the session, all its matches being validated; null when none. */
    closesRound: number | null;
    /** Round deleted along with closing the session, no match having begun; null when none. */
    dropsRound: number | null;
    /** The next run of the job closes the session. */
    eligible: boolean;
}

/** A session opened from the "Sessions" tab: works on a cancelled one too. */
export interface SuperAdminTrainingSessionDetailDto {
    session: TrainingSessionPublicDto;
    rounds: TrainingRoundDto[];
    hasUnvalidatedMatchInLastRound: boolean;
    /** Only for an open session: null for a closed or cancelled one. */
    autoClose: SuperAdminTrainingSessionAutoCloseDto | null;
}

/** Club leaderboard, read from the most recent non-cancelled session (none: no entry). */
export interface SuperAdminTrainingClubRankingDto {
    scope: 'CLUB';
    sessionCode: string | null;
    entries: TrainingClubLeaderboardEntryDto[];
}

/** Leaderboard of one session of the training. */
export interface SuperAdminTrainingSessionRankingDto {
    scope: 'SESSION';
    sessionCode: string;
    entries: TrainingLeaderboardEntryDto[];
}

/** "Ranking" tab. */
export type SuperAdminTrainingRankingResultDto =
    SuperAdminTrainingClubRankingDto | SuperAdminTrainingSessionRankingDto;

function toIsoOrNull(date: Date | null | undefined): string | null {
    return date ? date.toISOString() : null;
}

export function toSuperAdminTrainingSessionRowDto(
    row: TrainingSessionStatsRow,
): SuperAdminTrainingSessionRowDto {
    return {
        id: row.id,
        code: row.code,
        date: row.date.toISOString(),
        status: row.status,
        closedAt: toIsoOrNull(row.closedAt),
        closedBy: row.closedBy ?? null,
        participantsCount: row.participantsCount,
        roundsCount: row.roundsCount,
        validatedMatchesCount: row.validatedMatchesCount,
        lastActivityAt: toIsoOrNull(row.lastActivityAt),
        restoreStatus:
            row.status === TrainingSessionStatus.CANCELLED
                ? statusAfterRestore(
                      row.cancelledFromStatus ?? null,
                      row.lastRoundHasUnfinishedMatch,
                  )
                : null,
    };
}

/**
 * Most recent first. The sort is stable: sessions of the same date keep the order they came in
 * (the last created first, from the repository).
 */
export function toSuperAdminTrainingSessionRows(
    rows: TrainingSessionStatsRow[],
): SuperAdminTrainingSessionRowDto[] {
    return [...rows]
        .sort((a, b) => b.date.getTime() - a.date.getTime())
        .map(toSuperAdminTrainingSessionRowDto);
}

/**
 * Member rows sorted by name. A session counts in `sessionsSinceJoined` when it is not cancelled
 * and dated on or after the member's creation - or when the member checked in to it: a member
 * created at check-in may be newer than the date of that very session.
 */
export function buildSuperAdminTrainingMemberRows(
    members: TrainingMember[],
    adminMemberId: string | null,
    stats: TrainingMemberStatsRow[],
    sessions: TrainingSessionStatsRow[],
): SuperAdminTrainingMemberRowDto[] {
    const statsByMember = new Map(stats.map((row) => [row.memberId, row]));
    const heldSessions = sessions.filter(
        (session) => session.status !== TrainingSessionStatus.CANCELLED,
    );
    const sessionDates = new Map(heldSessions.map((session) => [session.id, session.date]));

    return [...members]
        .sort((a, b) => a.name.localeCompare(b.name, 'fr'))
        .map((member) => {
            const memberStats = statsByMember.get(member.id);
            const attended = new Set(memberStats?.sessionIds ?? []);
            const attendedDates = [...attended]
                .map((sessionId) => sessionDates.get(sessionId))
                .filter((date): date is Date => date !== undefined);
            const lastSessionDate = attendedDates.length
                ? new Date(Math.max(...attendedDates.map((date) => date.getTime())))
                : null;
            return {
                id: member.id,
                name: member.name,
                isAdmin: member.id === adminMemberId,
                createdAt: member.createdAt.toISOString(),
                sessionsPlayed: attended.size,
                sessionsSinceJoined: heldSessions.filter(
                    (session) =>
                        session.date.getTime() >= member.createdAt.getTime() ||
                        attended.has(session.id),
                ).length,
                matchesPlayed: memberStats?.matchesPlayed ?? 0,
                lastSessionDate: toIsoOrNull(lastSessionDate),
            };
        });
}
