import { clubTargetOf } from '../utils/club-target.utils';
import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Training } from 'src/entities/training.entity';
import { TrainingMatchRepository } from '../repositories/training-match.repository';
import { TrainingMemberRepository } from '../repositories/training-member.repository';
import { TrainingSessionRepository } from '../repositories/training-session.repository';
import { TrainingMemberStatsDto } from '../responses/training-member-stats.dto';
import { toTrainingSeasonDto } from '../responses/training-season.dto';
import { computeBadges } from '../utils/badges.utils';
import { buildClubRanking } from '../utils/club-ranking.utils';
import { HistoryMatch } from '../utils/history-match.types';
import { buildMemberStats, collectMemberHistory, PeriodSession } from '../utils/member-stats.utils';
import { toParisDate } from '../utils/paris-date.utils';
import { TrainingSeason } from '../utils/season.utils';
import { competitionRanks } from '../utils/training-ranking.utils';
import { TrainingAuthService } from './training-auth.service';
import { TrainingClubMemberResolver } from './training-club-member-resolver.service';
import { TrainingClubRankingCache } from './training-club-ranking-cache.service';
import { TrainingParticipantViewService } from './training-participant-view.service';
import { TrainingSeasonsService } from './training-seasons.service';

@Injectable()
export class TrainingStatsService {
    private readonly logger = new Logger(TrainingStatsService.name);

    constructor(
        private readonly trainingMemberRepo: TrainingMemberRepository,
        private readonly trainingSessionRepo: TrainingSessionRepository,
        private readonly trainingMatchRepo: TrainingMatchRepository,
        private readonly trainingSeasonsService: TrainingSeasonsService,
        private readonly trainingAuthService: TrainingAuthService,
        private readonly participantViewService: TrainingParticipantViewService,
        private readonly clubRankingCache: TrainingClubRankingCache,
        private readonly clubMemberResolver: TrainingClubMemberResolver,
    ) {}

    /** Statistics of a roster member, for the training admin (password checked first). */
    async getMemberStatsForAdmin(
        code: string,
        password: string,
        memberId: string,
        seasonId?: string,
    ): Promise<TrainingMemberStatsDto> {
        const training = await this.trainingAuthService.findWithAdminAuth(code, password);
        return this.getMemberStats(training, memberId, seasonId);
    }

    /**
     * A player's own statistics: the member is the one behind the participant code, never an id
     * taken from the request. A guest (participant without a member) has none. Without `seasonId`,
     * the season of the participant's session, as the club ranking seen from that session.
     */
    async getOwnStats(
        sessionCode: string,
        participantCode: string,
        seasonId?: string,
    ): Promise<TrainingMemberStatsDto> {
        const { session, participant } = await this.participantViewService.findParticipantOrThrow(
            sessionCode,
            participantCode,
        );
        if (!participant.member) {
            this.logger.warn(
                `Own stats refused to guest participant ${participant.id} of session ${sessionCode}`,
            );
            throw new NotFoundException('Statistiques réservées aux membres du club.');
        }
        this.logger.log(
            `Own stats requested by participant ${participant.id} of session ${sessionCode}`,
        );
        return this.getMemberStats(
            session.training,
            participant.member.id,
            seasonId,
            toParisDate(session.date),
        );
    }

    /**
     * A player's own statistics from the club and member codes. No session is involved, so without
     * `seasonId` the newest season applies.
     */
    async getClubMemberStats(
        clubCode: string,
        memberCode: string,
        seasonId?: string,
    ): Promise<TrainingMemberStatsDto> {
        const { training, member } = await this.clubMemberResolver.resolveClubMember(
            clubCode,
            memberCode,
        );
        this.logger.debug(
            `Club stats requested by member ${member.id} of training ${training.code}`,
        );
        return this.getMemberStats(training, member.id, seasonId);
    }

    /**
     * Statistics of a roster member over a season (by default the one containing `defaultDay`, or
     * the newest; every session for `all`); badges are computed over the whole history, whatever
     * the season.
     */
    async getMemberStats(
        training: Training,
        memberId: string,
        seasonId?: string,
        defaultDay?: string,
    ): Promise<TrainingMemberStatsDto> {
        const member = await this.trainingMemberRepo.findById(memberId);
        if (!member || member.training.id !== training.id) {
            this.logger.warn(`Member ${memberId} not found in training ${training.code}`);
            throw new NotFoundException('Membre introuvable.');
        }
        const { seasons, season } = await this.trainingSeasonsService.resolve(
            training,
            seasonId,
            defaultDay,
        );

        // Taken before the read: an invalidation meanwhile keeps the ranking out of the cache.
        const ticket = this.clubRankingCache.ticket();
        // The whole history is read once, flat: the season, the club ranking and the badges are
        // all derived from it in memory.
        const allSessionIds = await this.trainingSessionRepo.findIdsByTrainingBetween(
            training.id,
            null,
            null,
        );
        const allMatches = await this.trainingMatchRepo.findValidatedBySessions(allSessionIds);
        const allSessions = sessionsOf(allMatches);
        const periodSessions = allSessions.filter((session) => isInSeason(session, season));
        const periodIds = new Set(periodSessions.map((session) => session.id));
        const periodMatches = allMatches.filter((match) => periodIds.has(match.session.id));
        const cachedRanking = this.clubRankingCache.get(training.id, season);
        const clubFigures = cachedRanking ?? buildClubRanking(periodMatches);
        if (!cachedRanking) {
            this.clubRankingCache.set(training.id, season, clubFigures, ticket);
        }
        const clubRanking = clubFigures.entries;

        const history = collectMemberHistory(member.id, allMatches, allSessions);
        const clubIndex = clubRanking.findIndex((entry) => entry.memberId === member.id);

        this.logger.log(
            `Stats of member ${member.id} (training ${training.code}, season ${season?.id ?? 'all'})`,
        );
        return {
            memberId: member.id,
            name: member.name,
            season: season ? toTrainingSeasonDto(season) : null,
            seasons: seasons.map(toTrainingSeasonDto),
            clubRank: clubIndex === -1 ? null : competitionRanks(clubRanking)[clubIndex],
            clubSize: clubRanking.length,
            clubTarget: clubTargetOf(clubRanking, member.id),
            ...buildMemberStats(member.id, periodMatches, periodSessions),
            badges: computeBadges(history.matches, history.sessions),
        };
    }
}

/** Distinct sessions of these matches: the sessions with at least one validated match. */
function sessionsOf(matches: HistoryMatch[]): PeriodSession[] {
    const sessions = new Map<string, PeriodSession>();
    for (const { session } of matches) {
        sessions.set(session.id, {
            id: session.id,
            code: session.code,
            date: session.date,
            status: session.status,
        });
    }
    return [...sessions.values()];
}

/** Whether the session's Paris day is in the season (every session when there is none). */
function isInSeason(session: PeriodSession, season: TrainingSeason | null): boolean {
    if (!season) {
        return true;
    }
    const day = toParisDate(session.date);
    return day >= season.from && day < season.to;
}
