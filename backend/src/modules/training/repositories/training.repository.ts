import { TrainingClubRankingCache } from '../services/training-club-ranking-cache.service';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Training } from 'src/entities/training.entity';
import { MatchStatus } from 'src/enum/status.enum';
import { TrainingSessionStatus } from 'src/enum/training.enum';
import {
    deleteManyByIds,
    findNamesByIds,
    updateAdminPasswordById,
} from 'src/utils/admin-crud.util';
import { paginateAdminSearch } from 'src/utils/admin-search.util';

export interface AdminTrainingSearchOptions {
    page: number;
    pageSize: number;
    search?: string;
    sortBy?: string;
    sortDir?: 'ASC' | 'DESC';
}

const ADMIN_TRAINING_SORTABLE_COLUMNS: Record<string, string> = {
    name: 'training.name',
    code: 'training.code',
    createdAt: 'training.createdAt',
    sessionsCount: 'sessions_count',
    openSessionsCount: 'open_sessions_count',
};

/** Counts loaded with each training of the super-admin search. */
export interface AdminTrainingSearchCounts {
    /** Sessions not cancelled. */
    sessionsCount: number;
    openSessionsCount: number;
    /** Roster members. */
    membersCount: number;
    /** Validated matches (byes excluded) of the sessions not cancelled. */
    validatedMatchesCount: number;
    /** Date of the latest session not cancelled; null when there is none. */
    lastSessionDate: Date | null;
}

export type AdminTrainingSearchItem = Training & AdminTrainingSearchCounts;

interface SearchCountsRow {
    id: string;
    validatedMatchesCount: number;
    lastSessionDate: Date | string | null;
}

/** Counts of the given trainings over their sessions not cancelled, one row each, in one query. */
const SEARCH_COUNTS_SQL = `
    WITH s AS (
        SELECT id, training_id, date
        FROM training_session
        WHERE training_id = ANY($1::uuid[]) AND status <> $2
    ),
    validated AS (
        SELECT s.training_id, COUNT(*)::int AS count
        FROM training_match m
        JOIN s ON s.id = m.session_id
        WHERE m.status = $3 AND NOT m."isBye"
        GROUP BY s.training_id
    ),
    last_session AS (
        SELECT training_id, MAX(date) AS date FROM s GROUP BY training_id
    )
    SELECT
        training.id,
        COALESCE(validated.count, 0) AS "validatedMatchesCount",
        last_session.date AS "lastSessionDate"
    FROM training
    LEFT JOIN validated ON validated.training_id = training.id
    LEFT JOIN last_session ON last_session.training_id = training.id
    WHERE training.id = ANY($1::uuid[])
`;

@Injectable()
export class TrainingRepository {
    constructor(
        @InjectRepository(Training)
        private readonly repo: Repository<Training>,
        private readonly clubRankingCache: TrainingClubRankingCache,
    ) {}

    count(): Promise<number> {
        return this.repo.count();
    }

    create(data: Partial<Training>): Training {
        return this.repo.create(data);
    }

    save(training: Partial<Training>): Promise<Training> {
        return this.repo.save(training as Training);
    }

    async setAdminMember(trainingId: string, memberId: string | null): Promise<void> {
        await this.repo.update(trainingId, { adminMemberId: memberId });
    }

    findByCode(code: string): Promise<Training | null> {
        return this.repo.findOneBy({ code });
    }

    /** Stored admin password hash only (column is `select: false`); null for an unknown code. */
    async findAdminPasswordHash(code: string): Promise<string | null> {
        const training = await this.repo
            .createQueryBuilder('training')
            .select('training.id')
            .addSelect('training.adminPassword')
            .where('training.code = :code', { code })
            .getOne();
        return training?.adminPassword ?? null;
    }

    /** Loads a training for an admin whose password has already been verified (TrainingAuthService). */
    findForAdmin(code: string, withMembers = false): Promise<Training | null> {
        const queryBuilder = this.repo
            .createQueryBuilder('training')
            .where('training.code = :code', { code });

        if (withMembers) {
            queryBuilder.leftJoinAndSelect('training.members', 'member');
        }

        return queryBuilder.getOne();
    }

    /** Without relations; the admin password stays out (`select: false`). */
    findById(id: string): Promise<Training | null> {
        return this.repo.findOne({ where: { id } });
    }

    async searchForAdmin(
        options: AdminTrainingSearchOptions,
    ): Promise<{ items: AdminTrainingSearchItem[]; total: number }> {
        const queryBuilder = this.repo
            .createQueryBuilder('training')
            .loadRelationCountAndMap('training.membersCount', 'training.members')
            // Cancelled sessions are left out, as on the detail page and in the other counts.
            .loadRelationCountAndMap(
                'training.sessionsCount',
                'training.sessions',
                'countedSession',
                (qb) =>
                    qb.where('countedSession.status <> :cancelledStatus', {
                        cancelledStatus: TrainingSessionStatus.CANCELLED,
                    }),
            )
            .loadRelationCountAndMap(
                'training.openSessionsCount',
                'training.sessions',
                'openSession',
                (qb) =>
                    qb.where('openSession.status = :openStatus', {
                        openStatus: TrainingSessionStatus.OPEN,
                    }),
            )
            .addSelect(
                (qb) =>
                    qb
                        .subQuery()
                        .select('COUNT(*)')
                        .from('training_session', 's')
                        .where('s.training_id = training.id')
                        .andWhere('s.status <> :cancelledStatus', {
                            cancelledStatus: TrainingSessionStatus.CANCELLED,
                        }),
                'sessions_count',
            )
            .addSelect(
                (qb) =>
                    qb
                        .subQuery()
                        .select('COUNT(*)')
                        .from('training_session', 'os')
                        .where('os.training_id = training.id')
                        .andWhere('os.status = :openStatus', {
                            openStatus: TrainingSessionStatus.OPEN,
                        }),
                'open_sessions_count',
            );

        const { items, total } = await paginateAdminSearch(
            queryBuilder,
            options,
            '(unaccent(training.name) ILIKE unaccent(:search) OR unaccent(training.code) ILIKE unaccent(:search))',
            ADMIN_TRAINING_SORTABLE_COLUMNS,
            'training.createdAt',
        );

        // One grouped query for the whole page, whatever its size.
        const counts = await this.findSearchCounts(items.map((item) => item.id));
        return {
            items: items.map((item) => {
                const row = counts.get(item.id);
                const lastSessionDate = row?.lastSessionDate;
                return Object.assign(item as AdminTrainingSearchItem, {
                    validatedMatchesCount: row?.validatedMatchesCount ?? 0,
                    lastSessionDate: lastSessionDate ? new Date(lastSessionDate) : null,
                });
            }),
            total,
        };
    }

    private async findSearchCounts(ids: string[]): Promise<Map<string, SearchCountsRow>> {
        if (!ids.length) return new Map();
        const rows: SearchCountsRow[] = await this.repo.query(SEARCH_COUNTS_SQL, [
            ids,
            TrainingSessionStatus.CANCELLED,
            MatchStatus.VALIDATED,
        ]);
        return new Map(rows.map((row) => [row.id, row]));
    }

    findNamesByIds(ids: string[]): Promise<string[]> {
        return findNamesByIds(this.repo, ids);
    }

    async deleteMany(ids: string[]): Promise<void> {
        await deleteManyByIds(this.repo, ids);
        this.clubRankingCache.invalidate();
    }

    updateAdminPassword(id: string, newPasswordHash: string): Promise<void> {
        return updateAdminPasswordById(this.repo, id, newPasswordHash, 'Entraînement introuvable.');
    }
}
