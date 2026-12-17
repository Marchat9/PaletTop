import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThan, Repository, SelectQueryBuilder } from 'typeorm';
import {
    deleteManyByIds,
    findNamesByIds,
    updateAdminPasswordById,
} from 'src/utils/admin-crud.util';
import { paginateAdminSearch } from 'src/utils/admin-search.util';
import { Team } from 'src/entities/team.entity';
import { TournamentMatch } from 'src/entities/tounament-match.entity';
import { TournamentPool } from 'src/entities/tournament-pool.entity';
import { Tournament } from 'src/entities/tournament.entity';
import { MatchStatus, TournamentStatus } from 'src/enum/status.enum';
import { CompetitionMode } from 'src/enum/tounament.enum';
import { MatchesSession } from 'src/entities/matches-session.entity';

export interface TournamentLoadOptions {
    withTeams?: boolean;
    withMatchesInTeams?: boolean;
    withMatches?: boolean;
    withSessions?: boolean;
    withPools?: boolean;
}

/** Identifies a tournament by its code, or by its id when no code is given. */
export interface TournamentLookup {
    code?: string;
    id?: string;
}

function applyLookup(queryBuilder: SelectQueryBuilder<Tournament>, where: TournamentLookup): void {
    if (where.code) {
        queryBuilder.where('tournament.code = :code', { code: where.code });
    } else {
        queryBuilder.where('tournament.id = :id', { id: where.id });
    }
}

const ADMIN_TOURNAMENT_SORTABLE_COLUMNS: Record<string, string> = {
    name: 'tournament.name',
    code: 'tournament.code',
    status: 'tournament.status',
    date: 'tournament.date',
    createdAt: 'tournament.createdAt',
    teamsCount: 'teams_count',
};

export interface AdminTournamentSearchOptions {
    page: number;
    pageSize: number;
    search?: string;
    status?: TournamentStatus;
    mode?: CompetitionMode;
    sortBy?: string;
    sortDir?: 'ASC' | 'DESC';
}

/** Counts loaded with each tournament of the super-admin search. */
export interface AdminTournamentSearchCounts {
    teamsCount: number;
    /** Validated matches, byes excluded. */
    validatedMatchesCount: number;
    /** Every generated match, byes excluded. */
    totalMatchesCount: number;
    /** See TOURNAMENT_LAST_ACTIVITY; null for a tournament never started. */
    lastActivityAt: Date | null;
    /** See TOURNAMENT_AWAITING_VALIDATION. */
    awaitingValidation: boolean;
}

export type AdminTournamentSearchItem = Tournament & AdminTournamentSearchCounts;

/** An ACTIVE tournament with the progress of the round it is at. */
export interface TournamentLiveStatsRow {
    id: string;
    code: string;
    name: string;
    /**
     * Same rule as computeTournamentProgress: the last round still holding an unvalidated match
     * (bye excluded), else the last round; null before any round.
     */
    currentRound: number | null;
    /** Validated matches of the current round, byes excluded. */
    validatedMatches: number;
    /** Matches of the current round, byes excluded. */
    totalMatches: number;
    /** See TOURNAMENT_AWAITING_VALIDATION. */
    awaitingValidation: boolean;
    lastActivityAt: Date | null;
}

/** Tournament play over the whole history. */
export interface TournamentPlayStatsRow {
    /** Validated matches, byes excluded: what the global ranking counts. */
    matchesPlayed: number;
    /** Player rows whose team played one of those matches. */
    distinctPlayers: number;
}

interface SearchCountsRow {
    id: string;
    validatedMatchesCount: number;
    totalMatchesCount: number;
    awaitingValidation: boolean;
    lastActivityAt: Date | string | null;
}

interface TeamsCountItem {
    teamsCount: number;
}

/**
 * Last activity of a tournament: its latest match start or finish, or its activation when no match
 * moved since (GREATEST ignores nulls). Like findLastScoreAt, but a match being played counts too.
 * Expects the tournament as `t` and the `activity` CTE below.
 */
const TOURNAMENT_LAST_ACTIVITY =
    'GREATEST(activity.last_started, activity.last_finished, t."activatedAt")';

const TOURNAMENT_ACTIVITY_CTE = `
    activity AS (
        SELECT
            m."tournamentId" AS tournament_id,
            MAX(m."startedAt") AS last_started,
            MAX(m."finishedAt") AS last_finished
        FROM tournament_match m
        WHERE m."tournamentId" IN (SELECT id FROM t)
        GROUP BY m."tournamentId"
    )
`;

/**
 * Current round of each tournament of `t`: the last round still holding an unvalidated match (bye
 * excluded), else the last round (same rule as computeTournamentProgress). Byes excluded, `total`
 * counts its matches, `validated` the VALIDATED ones ($2) and `playing` those still to be played
 * or being played (PENDING $3, ONGOING $4).
 */
const TOURNAMENT_CURRENT_ROUND_CTES = `
    rounds AS (
        SELECT
            ms.tournament_id,
            ms."sessionNumber" AS session_number,
            (COUNT(m.id) FILTER (WHERE NOT m."isBye"))::int AS total,
            (COUNT(m.id) FILTER (WHERE NOT m."isBye" AND m.status = $2))::int AS validated,
            (COUNT(m.id) FILTER (WHERE NOT m."isBye" AND m.status IN ($3, $4)))::int AS playing
        FROM matches_session ms
        LEFT JOIN tournament_match m ON m.session_id = ms.id
        WHERE ms.tournament_id IN (SELECT id FROM t)
        GROUP BY ms.id, ms.tournament_id, ms."sessionNumber"
    ),
    current_round AS (
        SELECT DISTINCT ON (tournament_id) tournament_id, session_number, total, validated, playing
        FROM rounds
        ORDER BY tournament_id, (validated < total) DESC, session_number DESC
    )
`;

/**
 * True when the current round still has unvalidated matches but none left to play: every one has
 * its score and only waits for the organizer's validation. Expects the `current_round` CTE.
 */
const TOURNAMENT_AWAITING_VALIDATION =
    'COALESCE(current_round.validated < current_round.total AND current_round.playing = 0, false)';

/** Match counts and last activity of the given tournaments, one row each, in one query. */
const SEARCH_COUNTS_SQL = `
    WITH t AS (
        SELECT id, "activatedAt" FROM tournament WHERE id = ANY($1::uuid[])
    ),
    matches AS (
        SELECT
            m."tournamentId" AS tournament_id,
            COUNT(*)::int AS total,
            (COUNT(*) FILTER (WHERE m.status = $2))::int AS validated
        FROM tournament_match m
        WHERE m."tournamentId" IN (SELECT id FROM t) AND NOT m."isBye"
        GROUP BY m."tournamentId"
    ),
    ${TOURNAMENT_CURRENT_ROUND_CTES},
    ${TOURNAMENT_ACTIVITY_CTE}
    SELECT
        t.id,
        COALESCE(matches.validated, 0) AS "validatedMatchesCount",
        COALESCE(matches.total, 0) AS "totalMatchesCount",
        ${TOURNAMENT_AWAITING_VALIDATION} AS "awaitingValidation",
        ${TOURNAMENT_LAST_ACTIVITY} AS "lastActivityAt"
    FROM t
    LEFT JOIN matches ON matches.tournament_id = t.id
    LEFT JOIN current_round ON current_round.tournament_id = t.id
    LEFT JOIN activity ON activity.tournament_id = t.id
`;

/**
 * Every ACTIVE tournament with its current round (see TournamentLiveStatsRow) and last activity.
 * Rounds are grouped once for all of them: one query whatever their number.
 */
const LIVE_STATS_SQL = `
    WITH t AS (
        SELECT id, code, name, "activatedAt" FROM tournament WHERE status = $1
    ),
    ${TOURNAMENT_CURRENT_ROUND_CTES},
    ${TOURNAMENT_ACTIVITY_CTE}
    SELECT
        t.id,
        t.code,
        t.name,
        current_round.session_number AS "currentRound",
        COALESCE(current_round.validated, 0) AS "validatedMatches",
        COALESCE(current_round.total, 0) AS "totalMatches",
        ${TOURNAMENT_AWAITING_VALIDATION} AS "awaitingValidation",
        ${TOURNAMENT_LAST_ACTIVITY} AS "lastActivityAt"
    FROM t
    LEFT JOIN current_round ON current_round.tournament_id = t.id
    LEFT JOIN activity ON activity.tournament_id = t.id
    ORDER BY "lastActivityAt" DESC NULLS LAST, t.name
`;

/**
 * Over every tournament not cancelled and every date (like the cancelled training sessions,
 * cancelled tournaments are left out): validated matches, byes excluded (VALIDATED only, as the
 * global ranking of RankingService counts them), and the player rows of the teams that played them. A
 * player row belongs to one tournament: the same person in two tournaments counts twice.
 */
const PLAY_STATS_SQL = `
    WITH played AS (
        SELECT m."teamAId" AS team_a_id, m."teamBId" AS team_b_id
        FROM tournament_match m
        JOIN tournament t ON t.id = m."tournamentId"
        WHERE t.status <> $2 AND m.status = $1 AND NOT m."isBye"
    )
    SELECT
        (SELECT COUNT(*) FROM played)::int AS "matchesPlayed",
        (
            SELECT COUNT(*)
            FROM players p
            WHERE p.team_id IN (SELECT team_a_id FROM played UNION SELECT team_b_id FROM played)
        )::int AS "distinctPlayers"
`;

function toDateOrNull(value: Date | string | null): Date | null {
    return value ? new Date(value) : null;
}

@Injectable()
export class TournamentRepository {
    constructor(
        @InjectRepository(Tournament)
        private readonly repo: Repository<Tournament>,
    ) {}

    findAll(): Promise<Tournament[]> {
        return this.repo.find();
    }

    /**
     * The tournament and its configuration, without its teams: `Tournament.teams` is eager, and
     * joining them (plus the DISTINCT wrapper TypeORM adds to a joined `LIMIT 1`) made this lookup
     * slow on big tournaments. Load them with `findWithRelations` when they are needed.
     */
    findByCode(code: string): Promise<Tournament | null> {
        return this.repo.findOne({ where: { code }, loadEagerRelations: false });
    }

    /**
     * Light query returning only the stored admin password hash (column is `select: false`), so
     * that a wrong password is rejected before any team, match or pool is loaded.
     * Returns null when the tournament is unknown.
     */
    async findAdminPasswordHash(where: TournamentLookup): Promise<string | null> {
        const queryBuilder = this.repo
            .createQueryBuilder('tournament')
            .select('tournament.id')
            .addSelect('tournament.adminPassword');
        applyLookup(queryBuilder, where);

        const tournament = await queryBuilder.getOne();
        return tournament?.adminPassword ?? null;
    }

    /**
     * Loads a tournament for an admin whose password has already been verified
     * (see TournamentAuthService). Returns null when the tournament is unknown.
     */
    async findForAdmin(
        where: TournamentLookup,
        options: TournamentLoadOptions = {},
    ): Promise<Tournament | null> {
        const queryBuilder = this.repo.createQueryBuilder('tournament');
        applyLookup(queryBuilder, where);

        if (options.withTeams) {
            queryBuilder
                .leftJoinAndSelect('tournament.teams', 'team')
                .leftJoinAndSelect('team.players', 'player')
                .leftJoinAndSelect('player.club', 'club');
        }

        const tournament = await queryBuilder.getOne();
        if (!tournament) return null;

        // Loaded as their own query rather than joined onto the one above: teams, matches and
        // pools are all one-to-many off the tournament row, so joining any two of them together
        // multiplies their row counts (e.g. team_count x match_count) instead of just adding
        // them — this is what caused an OOM on large tournaments.
        if (options.withMatches) {
            tournament.matches = await this.repo.manager
                .createQueryBuilder(TournamentMatch, 'match')
                .leftJoinAndSelect('match.teamA', 'matchTeamA')
                .leftJoinAndSelect('match.teamB', 'matchTeamB')
                // The elimination draw tracks each table's winners/losers by `pool.name`
                // (the group key), and the final standings group teams by their table: both need
                // the pool relation, which is `eager: false` and so must be joined explicitly.
                .leftJoinAndSelect('match.pool', 'matchPool')
                .where('match.tournament = :tournamentId', { tournamentId: tournament.id })
                .getMany();
        }

        if (options.withPools) {
            tournament.pools = await this.repo.manager
                .createQueryBuilder(TournamentPool, 'pool')
                .leftJoinAndSelect('pool.teams', 'pool_team')
                .leftJoinAndSelect('pool_team.players', 'pool_player')
                .leftJoinAndSelect('pool_player.club', 'pool_club')
                .where('pool.tournament = :tournamentId', { tournamentId: tournament.id })
                .orderBy('pool.poolNumber', 'ASC')
                .getMany();
        }

        if (options.withSessions) {
            tournament.matchsSessions = await this.repo.manager
                .createQueryBuilder(MatchesSession, 'session')
                .leftJoinAndSelect('session.matches', 'session_match')
                .leftJoinAndSelect('session_match.teamA', 'session_match_team_a')
                .leftJoinAndSelect('session_match.teamB', 'session_match_team_b')
                .leftJoinAndSelect('session_match.pool', 'session_match_pool')
                .where('session.tournament = :tournamentId', { tournamentId: tournament.id })
                .orderBy('session.sessionNumber', 'ASC')
                .getMany();
        }

        return tournament;
    }

    async findWithRelations(
        where: { id?: string; code?: string },
        options: TournamentLoadOptions,
    ): Promise<Tournament | null> {
        const tournament = await this.repo.findOne({
            where: where.id ? { id: where.id } : { code: where.code },
            // 'query' forces one query per relation instead of a single query joining
            // every one-to-many relation together. Without it, requesting teams + matches
            // + matchsSessions.matches at once (all to-many off the same tournament row)
            // makes TypeORM cross-join them in SQL — team_count x match_count x
            // session_match_count rows — which is what caused an OOM crash on large
            // tournaments (e.g. 256 teams x 128 matches x 128 session matches).
            relationLoadStrategy: 'query',
            relations: {
                ...(options.withTeams && { teams: { players: true } }),
                ...((options.withMatches || options.withMatchesInTeams) && {
                    matches: { teamA: true, teamB: true, pool: true },
                }),
                ...(options.withSessions && {
                    matchsSessions: { matches: { teamA: true, teamB: true, pool: true } },
                }),
            },
        });

        if (!tournament) return null;

        if (
            options.withTeams &&
            options.withMatchesInTeams &&
            tournament.teams &&
            tournament.matches
        ) {
            tournament.teams = tournament.teams.map((team) => ({
                ...team,
                matches: tournament.matches.filter(
                    (m) => m.teamA?.id === team.id || m.teamB?.id === team.id,
                ),
            })) as unknown as Team[];
        }

        if (!options.withMatches) {
            Reflect.deleteProperty(tournament, 'matches');
        }

        return tournament;
    }

    /** When the last match of the tournament was finished; null before any score. */
    async findLastScoreAt(tournamentId: string): Promise<Date | null> {
        const row = await this.repo.manager
            .createQueryBuilder(TournamentMatch, 'match')
            .select('MAX(match.finishedAt)', 'lastScoreAt')
            .where('match.tournament = :tournamentId', { tournamentId })
            .getRawOne<{ lastScoreAt: Date | string | null }>();
        return row?.lastScoreAt ? new Date(row.lastScoreAt) : null;
    }

    async searchForAdmin(
        options: AdminTournamentSearchOptions,
    ): Promise<{ items: AdminTournamentSearchItem[]; total: number }> {
        const queryBuilder = this.repo
            .createQueryBuilder('tournament')
            .loadRelationCountAndMap('tournament.teamsCount', 'tournament.teams')
            .addSelect(
                (qb) =>
                    qb
                        .subQuery()
                        .select('COUNT(*)')
                        .from('team', 't')
                        .where('t.tournament_id = tournament.id'),
                'teams_count',
            );

        if (options.status) {
            queryBuilder.andWhere('tournament.status = :status', { status: options.status });
        }
        if (options.mode) {
            queryBuilder.andWhere('tournament.configuration.competitionMode = :mode', {
                mode: options.mode,
            });
        }

        const { items, total } = await paginateAdminSearch(
            queryBuilder,
            options,
            '(unaccent(tournament.name) ILIKE unaccent(:search) OR unaccent(tournament.code) ILIKE unaccent(:search))',
            ADMIN_TOURNAMENT_SORTABLE_COLUMNS,
            'tournament.createdAt',
        );

        // One grouped query for the whole page, whatever its size.
        const counts = await this.findSearchCounts(items.map((item) => item.id));
        return {
            items: items.map((item) => {
                const row = counts.get(item.id);
                return Object.assign(item, {
                    teamsCount: (item as Tournament & TeamsCountItem).teamsCount,
                    validatedMatchesCount: row?.validatedMatchesCount ?? 0,
                    totalMatchesCount: row?.totalMatchesCount ?? 0,
                    awaitingValidation: row?.awaitingValidation ?? false,
                    lastActivityAt: toDateOrNull(row?.lastActivityAt ?? null),
                });
            }),
            total,
        };
    }

    private async findSearchCounts(ids: string[]): Promise<Map<string, SearchCountsRow>> {
        if (!ids.length) return new Map();
        const rows: SearchCountsRow[] = await this.repo.query(SEARCH_COUNTS_SQL, [
            ids,
            MatchStatus.VALIDATED,
            MatchStatus.PENDING,
            MatchStatus.ONGOING,
        ]);
        return new Map(rows.map((row) => [row.id, row]));
    }

    /** Every ACTIVE tournament with the progress of its current round. */
    async findLiveStats(): Promise<TournamentLiveStatsRow[]> {
        const rows: TournamentLiveStatsRow[] = await this.repo.query(LIVE_STATS_SQL, [
            TournamentStatus.ACTIVE,
            MatchStatus.VALIDATED,
            MatchStatus.PENDING,
            MatchStatus.ONGOING,
        ]);
        return rows.map((row) => ({ ...row, lastActivityAt: toDateOrNull(row.lastActivityAt) }));
    }

    /** Played matches and players over the whole history (see PLAY_STATS_SQL). */
    async findPlayStats(): Promise<TournamentPlayStatsRow> {
        const rows: TournamentPlayStatsRow[] = await this.repo.query(PLAY_STATS_SQL, [
            MatchStatus.VALIDATED,
            TournamentStatus.CANCELLED,
        ]);
        return rows[0] ?? { matchesPlayed: 0, distinctPlayers: 0 };
    }

    private statusTimestamps(
        status: TournamentStatus,
    ): Partial<Pick<Tournament, 'activatedAt' | 'completedAt'>> {
        switch (status) {
            case TournamentStatus.ACTIVE:
                return { activatedAt: new Date() };
            case TournamentStatus.COMPLETED:
                return { completedAt: new Date() };
            default:
                return {};
        }
    }

    async updateStatus(tournament: Tournament, status: TournamentStatus): Promise<Tournament> {
        const newData = { status, ...this.statusTimestamps(status) };
        await this.repo.update(tournament.id, newData);
        return {
            ...tournament,
            ...newData,
        };
    }

    save(tournament: Partial<Tournament>): Promise<Tournament> {
        return this.repo.save(tournament as Tournament);
    }

    create(data: Partial<Tournament>): Tournament {
        return this.repo.create(data);
    }

    findExpiredCompleted(retentionDays: number): Promise<Tournament[]> {
        return this.repo.find({
            where: {
                status: TournamentStatus.COMPLETED,
                completedAt: LessThan(this.daysAgo(retentionDays)),
            },
        });
    }

    findExpiredActive(retentionDays: number): Promise<Tournament[]> {
        return this.repo.find({
            where: {
                status: TournamentStatus.ACTIVE,
                activatedAt: LessThan(this.daysAgo(retentionDays)),
            },
        });
    }

    findExpiredDrafts(retentionDays: number, maxFutureDays: number): Promise<Tournament[]> {
        return (
            this.repo
                .createQueryBuilder('tournament')
                .where('tournament.status = :status', { status: TournamentStatus.DRAFT })
                // draft must be at least `retentionDays` old
                .andWhere('tournament.createdAt < :createdThreshold', {
                    createdThreshold: this.daysAgo(retentionDays),
                })
                // and its planned date must look abandoned: too far in the future, or already before it was created
                .andWhere(
                    '(tournament.date > :futureThreshold OR tournament.date < tournament.createdAt)',
                    { futureThreshold: this.daysFromNow(maxFutureDays) },
                )
                .getMany()
        );
    }

    findNamesByIds(ids: string[]): Promise<string[]> {
        return findNamesByIds(this.repo, ids);
    }

    deleteMany(ids: string[]): Promise<void> {
        return deleteManyByIds(this.repo, ids);
    }

    async updateStatusMany(ids: string[], status: TournamentStatus): Promise<void> {
        if (!ids.length) return;
        // Deliberate raw status flip — does NOT run the orchestration that
        // startTournament()/completeTournament() normally do (pool draw, session
        // creation/closure, websocket events). Setting a tournament to ACTIVE or
        // COMPLETED through this path can leave it without pools/sessions/matches.
        // Accepted as an "I know what I'm doing" super admin escape hatch — the
        // frontend must warn strongly and recommend only using this for CANCELLED.
        // Timestamp bookkeeping (activatedAt/completedAt) is still kept in sync via
        // statusTimestamps() so the cleanup cron's retention queries stay correct.
        await this.repo.update(ids, { status, ...this.statusTimestamps(status) });
    }

    updateAdminPassword(id: string, newPasswordHash: string): Promise<void> {
        return updateAdminPasswordById(this.repo, id, newPasswordHash, 'Tournoi introuvable.');
    }

    private daysAgo(days: number): Date {
        const date = new Date();
        date.setDate(date.getDate() - days);
        return date;
    }

    private daysFromNow(days: number): Date {
        return this.daysAgo(-days);
    }

    async countByStatus(): Promise<Record<TournamentStatus, number>> {
        const rows = await this.repo
            .createQueryBuilder('tournament')
            .select('tournament.status', 'status')
            .addSelect('COUNT(*)', 'count')
            .groupBy('tournament.status')
            .getRawMany<{ status: TournamentStatus; count: string }>();

        const counts: Record<TournamentStatus, number> = {
            [TournamentStatus.DRAFT]: 0,
            [TournamentStatus.ACTIVE]: 0,
            [TournamentStatus.COMPLETED]: 0,
            [TournamentStatus.CANCELLED]: 0,
        };
        for (const row of rows) {
            counts[row.status] = Number(row.count);
        }
        return counts;
    }
}
