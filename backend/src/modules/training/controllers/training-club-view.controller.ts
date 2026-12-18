import { Controller, Get, Logger, Param, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { runGuarded } from 'src/utils/run-guarded.util';
import { TrainingClubViewQueryDto } from '../dto/training-club-view-query.dto';
import { TrainingOwnStatsQueryDto } from '../dto/training-own-stats-query.dto';
import { TrainingClubRankingDto } from '../responses/training-club-ranking.dto';
import { TrainingClubViewDto } from '../responses/training-club-view.dto';
import { TrainingMemberStatsDto } from '../responses/training-member-stats.dto';
import { TrainingClubViewService } from '../services/training-club-view.service';
import { TrainingStatsService } from '../services/training-stats.service';

/** The two codes are the only credentials: stricter than the global limit, per IP. */
export const CLUB_VIEW_THROTTLE = { limit: 30, ttl: 60_000 };

/** Past sessions sent per page of the club view. */
export const CLUB_VIEW_PAGE_SIZE = 10;

@Controller('trainings')
export class TrainingClubViewController {
    private readonly logger = new Logger(TrainingClubViewController.name);

    constructor(
        private readonly clubViewService: TrainingClubViewService,
        private readonly statsService: TrainingStatsService,
    ) {}

    @Get(':clubCode/members/:memberCode/club-view')
    @Throttle({ default: CLUB_VIEW_THROTTLE })
    getClubView(
        @Param('clubCode') clubCode: string,
        @Param('memberCode') memberCode: string,
        @Query() query: TrainingClubViewQueryDto,
    ): Promise<TrainingClubViewDto> {
        return runGuarded(this.logger, 'Erreur lors de la récupération du club.', () =>
            this.clubViewService.getClubView(clubCode, memberCode, {
                pastOffset: query.pastOffset ?? 0,
                pageSize: CLUB_VIEW_PAGE_SIZE,
                sessionCode: query.sessionCode,
            }),
        );
    }

    /** The member's own statistics, from the same two codes. */
    @Get(':clubCode/members/:memberCode/stats')
    @Throttle({ default: CLUB_VIEW_THROTTLE })
    getStats(
        @Param('clubCode') clubCode: string,
        @Param('memberCode') memberCode: string,
        @Query() query: TrainingOwnStatsQueryDto,
    ): Promise<TrainingMemberStatsDto> {
        return runGuarded(this.logger, 'Erreur lors de la récupération des statistiques.', () =>
            this.statsService.getClubMemberStats(clubCode, memberCode, query.seasonId),
        );
    }

    /** The club ranking of a season, from the two codes of a player. */
    @Get(':clubCode/members/:memberCode/club-ranking')
    @Throttle({ default: CLUB_VIEW_THROTTLE })
    getClubRanking(
        @Param('clubCode') clubCode: string,
        @Param('memberCode') memberCode: string,
        @Query() query: TrainingOwnStatsQueryDto,
    ): Promise<TrainingClubRankingDto> {
        return runGuarded(this.logger, 'Erreur lors de la récupération du classement.', () =>
            this.clubViewService.getClubRanking(clubCode, memberCode, query.seasonId),
        );
    }
}
