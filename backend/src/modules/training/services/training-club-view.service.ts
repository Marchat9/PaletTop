import { Injectable, Logger } from '@nestjs/common';
import { TrainingMember } from 'src/entities/training-member.entity';
import { TrainingSession } from 'src/entities/training-session.entity';
import { TrainingSessionRepository } from '../repositories/training-session.repository';
import {
    TrainingClubViewDto,
    TrainingClubViewSessionDto,
} from '../responses/training-club-view.dto';
import { TrainingClubRankingDto } from '../responses/training-club-ranking.dto';
import { TrainingSessionLineDto } from '../responses/training-member-stats.dto';
import { countDistinctParticipants } from '../utils/participant-count.utils';
import { TrainingClubMemberResolver } from './training-club-member-resolver.service';
import { TrainingLeaderboardService } from './training-leaderboard.service';
import { TrainingStatsService } from './training-stats.service';

/** Which sessions of the club a view carries. */
export interface ClubViewOptions {
    /** Number of past sessions already received: 0 for the first page, which also has the open ones. */
    pastOffset: number;
    /** Past sessions per page. */
    pageSize: number;
    /** A session the view must contain as `focusSession`, whatever the page. */
    sessionCode?: string;
}

@Injectable()
export class TrainingClubViewService {
    private readonly logger = new Logger(TrainingClubViewService.name);

    constructor(
        private readonly clubMemberResolver: TrainingClubMemberResolver,
        private readonly sessionRepo: TrainingSessionRepository,
        private readonly statsService: TrainingStatsService,
        private readonly leaderboardService: TrainingLeaderboardService,
    ) {}

    /** The club ranking over a season (the newest by default) or `all`, for a player of the club. */
    async getClubRanking(
        clubCode: string,
        memberCode: string,
        seasonId?: string,
    ): Promise<TrainingClubRankingDto> {
        const { training, member } = await this.clubMemberResolver.resolveClubMember(
            clubCode,
            memberCode,
        );
        this.logger.debug(
            `Club ranking of training ${training.code} served to member ${member.id}`,
        );
        return this.leaderboardService.getClubRankingOf(training, seasonId);
    }

    /** The sessions of the club, each reduced to what concerns the member behind `memberCode`. */
    async getClubView(
        clubCode: string,
        memberCode: string,
        options: ClubViewOptions,
    ): Promise<TrainingClubViewDto> {
        const { training, member } = await this.clubMemberResolver.resolveClubMember(
            clubCode,
            memberCode,
        );
        const isFirstPage = options.pastOffset === 0;
        const [open, past, pastTotal, focus, stats] = await Promise.all([
            // The open sessions are all sent with the first page, and not again with the next ones.
            isFirstPage ? this.sessionRepo.findOpenForClubView(training.id) : [],
            this.sessionRepo.findPastForClubView(training.id, options.pastOffset, options.pageSize),
            this.sessionRepo.countPastForClubView(training.id),
            options.sessionCode
                ? this.sessionRepo.findOneForClubView(training.id, options.sessionCode)
                : null,
            this.statsService.getMemberStats(training, member.id, 'all'),
        ]);
        const resultByCode = new Map(stats.history.map((line) => [line.sessionCode, line]));
        const toLine = (session: TrainingSession) => toViewSession(session, member, resultByCode);

        // The access log already says who asked for which club: this one is only for debugging.
        this.logger.debug(`Club view of training ${training.code} served to member ${member.id}`);
        return {
            clubName: training.name,
            memberId: member.id,
            memberName: member.name,
            sessions: [...open, ...past].map(toLine),
            pastTotal,
            focusSession: focus ? toLine(focus) : null,
        };
    }
}

function toViewSession(
    session: TrainingSession,
    member: TrainingMember,
    resultByCode: Map<string, TrainingSessionLineDto>,
): TrainingClubViewSessionDto {
    const participant = session.participants.find(
        (candidate) => candidate.member?.id === member.id,
    );
    const line = participant ? resultByCode.get(session.code) : undefined;
    return {
        code: session.code,
        name: session.name,
        date: session.date.toISOString(),
        status: session.status,
        participantsCount: countDistinctParticipants(session.participants),
        participated: !!participant,
        participantCode: participant?.code ?? null,
        result: line
            ? {
                  played: line.played,
                  wins: line.wins,
                  losses: line.losses,
                  rank: line.rank,
                  of: line.of,
              }
            : null,
    };
}
