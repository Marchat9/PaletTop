import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Training } from 'src/entities/training.entity';
import { TrainingSession } from 'src/entities/training-session.entity';
import { AppSettingKey } from 'src/enum/app-setting.enum';
import { TrainingSessionStatus } from 'src/enum/training.enum';
import { AppSettingsService } from 'src/modules/app-settings/app-settings.service';
import { TrainingMemberRepository } from 'src/modules/training/repositories/training-member.repository';
import { TrainingSessionRepository } from 'src/modules/training/repositories/training-session.repository';
import { TrainingRepository } from 'src/modules/training/repositories/training.repository';
import { TrainingRoundDto } from 'src/modules/training/responses/training-round.dto';
import { TrainingLeaderboardService } from 'src/modules/training/services/training-leaderboard.service';
import { TrainingRoundsService } from 'src/modules/training/services/training-rounds.service';
import { TrainingSessionsService } from 'src/modules/training/services/training-sessions.service';
import { evaluateAutoClose } from 'src/modules/training/utils/auto-close-eligibility.utils';
import { hasUnfinishedMatch } from 'src/modules/training/utils/round-status.utils';
import {
    SuperAdminTrainingMemberRowDto,
    SuperAdminTrainingOverviewDto,
    SuperAdminTrainingRankingResultDto,
    SuperAdminTrainingSessionAutoCloseDto,
    SuperAdminTrainingSessionDetailDto,
    SuperAdminTrainingSessionRowDto,
    buildSuperAdminTrainingMemberRows,
    toSuperAdminTrainingSessionRows,
} from './responses/super-admin-training-detail.dto';
import { SESSION_NOT_FOUND, TRAINING_NOT_FOUND } from './super-admin-id.pipe';

const RECENT_SESSIONS_SIZE = 5;

/**
 * Read-only data of the super-admin training page, one method per tab. The counts come from
 * grouped queries (one per list, whatever its size); the session contents and leaderboards reuse
 * the public services with the session code: no ranking logic here.
 */
@Injectable()
export class SuperAdminTrainingDetailService {
    private readonly logger = new Logger(SuperAdminTrainingDetailService.name);

    constructor(
        private readonly trainingRepo: TrainingRepository,
        private readonly trainingSessionRepo: TrainingSessionRepository,
        private readonly trainingMemberRepo: TrainingMemberRepository,
        private readonly sessionsService: TrainingSessionsService,
        private readonly roundsService: TrainingRoundsService,
        private readonly leaderboardService: TrainingLeaderboardService,
        private readonly appSettingsService: AppSettingsService,
    ) {}

    async getOverview(id: string): Promise<SuperAdminTrainingOverviewDto> {
        const training = await this.findTraining(id);
        const [sessionStats, membersCount] = await Promise.all([
            this.trainingSessionRepo.findStatsByTraining(training.id),
            this.trainingMemberRepo.countByTraining(training.id),
        ]);
        const sessions = toSuperAdminTrainingSessionRows(sessionStats);
        const heldSessions = sessions.filter(
            (session) => session.status !== TrainingSessionStatus.CANCELLED,
        );
        return {
            id: training.id,
            code: training.code,
            name: training.name,
            description: training.description,
            createdAt: training.createdAt.toISOString(),
            membersCount,
            sessionsCount: heldSessions.length,
            cancelledSessionsCount: sessions.length - heldSessions.length,
            validatedMatchesCount: heldSessions.reduce(
                (total, session) => total + session.validatedMatchesCount,
                0,
            ),
            openSession:
                sessions.find((session) => session.status === TrainingSessionStatus.OPEN) ?? null,
            recentSessions: sessions.slice(0, RECENT_SESSIONS_SIZE),
        };
    }

    async getSessions(id: string): Promise<SuperAdminTrainingSessionRowDto[]> {
        const training = await this.findTraining(id);
        const sessionStats = await this.trainingSessionRepo.findStatsByTraining(training.id);
        return toSuperAdminTrainingSessionRows(sessionStats);
    }

    async getSessionDetail(sessionId: string): Promise<SuperAdminTrainingSessionDetailDto> {
        const session = await this.findSession(sessionId);
        const [publicSession, rounds] = await Promise.all([
            this.sessionsService.getPublic(session.code),
            this.roundsService.listRounds(session.code),
        ]);
        const lastRound = rounds.reduce<TrainingRoundDto | null>(
            (last, round) => (!last || round.roundNumber > last.roundNumber ? round : last),
            null,
        );
        return {
            session: publicSession,
            rounds,
            hasUnvalidatedMatchInLastRound: lastRound ? hasUnfinishedMatch(lastRound) : false,
            autoClose:
                session.status === TrainingSessionStatus.OPEN
                    ? await this.autoCloseOf(session, lastRound)
                    : null,
        };
    }

    /** What the auto-close job would do with this open session, read with the job's own rules. */
    private async autoCloseOf(
        session: TrainingSession,
        lastRound: TrainingRoundDto | null,
    ): Promise<SuperAdminTrainingSessionAutoCloseDto> {
        const config = await this.appSettingsService.get(AppSettingKey.TRAINING_AUTO_CLOSE);
        const result = evaluateAutoClose(session.lastActivityAt, lastRound, config, new Date());
        return { ...result, eligibleFrom: result.eligibleFrom.toISOString() };
    }

    async getMembers(id: string): Promise<SuperAdminTrainingMemberRowDto[]> {
        const training = await this.findTraining(id);
        const [members, memberStats, sessionStats] = await Promise.all([
            this.trainingMemberRepo.findByTraining(training.id),
            this.trainingSessionRepo.findMemberStatsByTraining(training.id),
            this.trainingSessionRepo.findStatsByTraining(training.id),
        ]);
        return buildSuperAdminTrainingMemberRows(
            members,
            training.adminMemberId ?? null,
            memberStats,
            sessionStats,
        );
    }

    /**
     * Without a session: the club leaderboard seen from the most recent non-cancelled session,
     * i.e. over all of them. With one: that session's leaderboard, if it belongs to the training.
     */
    async getRanking(id: string, sessionId?: string): Promise<SuperAdminTrainingRankingResultDto> {
        const training = await this.findTraining(id);
        if (!sessionId) {
            const sessionCode = await this.trainingSessionRepo.findLatestNotCancelledCode(
                training.id,
            );
            const entries = sessionCode
                ? await this.leaderboardService.getClubLeaderboard(sessionCode)
                : [];
            return { scope: 'CLUB', sessionCode, entries };
        }

        const session = await this.findSession(sessionId);
        if (session.training.id !== training.id) {
            this.logger.warn(
                `Super-admin ranking refused: session ${session.code} is not in training ${training.code}`,
            );
            throw new NotFoundException(SESSION_NOT_FOUND);
        }
        const entries = await this.leaderboardService.getLeaderboard(session.code);
        return { scope: 'SESSION', sessionCode: session.code, entries };
    }

    private async findTraining(id: string): Promise<Training> {
        const training = await this.trainingRepo.findById(id);
        if (!training) {
            this.logger.warn(`Super-admin detail requested for unknown training ${id}`);
            throw new NotFoundException(TRAINING_NOT_FOUND);
        }
        return training;
    }

    private async findSession(sessionId: string): Promise<TrainingSession> {
        const session = await this.trainingSessionRepo.findByIdWithTraining(sessionId);
        if (!session) {
            this.logger.warn(
                `Super-admin detail requested for unknown training session ${sessionId}`,
            );
            throw new NotFoundException(SESSION_NOT_FOUND);
        }
        return session;
    }
}
