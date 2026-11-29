import { Body, Controller, Logger, Param, Post } from '@nestjs/common';
import { UuidParam } from 'src/decorators/uuid-param.decorator';
import { runGuarded } from 'src/utils/run-guarded.util';
import { CreateTrainingSeasonDto } from '../dto/create-training-season.dto';
import { TrainingPasswordDto } from '../dto/training-password.dto';
import { TrainingStatsQueryDto } from '../dto/training-stats-query.dto';
import { TrainingClubRankingDto } from '../responses/training-club-ranking.dto';
import { TrainingMemberStatsDto } from '../responses/training-member-stats.dto';
import { TrainingSeasonDto } from '../responses/training-season.dto';
import { TrainingLeaderboardService } from '../services/training-leaderboard.service';
import { TrainingSeasonsService } from '../services/training-seasons.service';
import { TrainingStatsService } from '../services/training-stats.service';

@Controller('trainings')
export class TrainingStatsController {
    private readonly logger = new Logger(TrainingStatsController.name);

    constructor(
        private readonly seasonsService: TrainingSeasonsService,
        private readonly leaderboardService: TrainingLeaderboardService,
        private readonly statsService: TrainingStatsService,
    ) {}

    @Post(':code/seasons')
    startManualSeason(
        @Param('code') code: string,
        @Body() dto: CreateTrainingSeasonDto,
    ): Promise<TrainingSeasonDto[]> {
        return runGuarded(
            this.logger,
            'Erreur lors de la création de la saison.',
            () =>
                this.seasonsService.startManualSeason(code, dto.password, {
                    startsOn: dto.startsOn,
                    endsOn: dto.endsOn ?? null,
                    name: dto.name || null,
                }),
            {
                // Two seasons started on the same day at the same time.
                pgErrorMessages: { '23505': 'Une saison commence déjà à cette date.' },
            },
        );
    }

    @Post(':code/seasons/automatic')
    resumeAutomatic(
        @Param('code') code: string,
        @Body() dto: TrainingPasswordDto,
    ): Promise<TrainingSeasonDto[]> {
        return runGuarded(this.logger, 'Erreur lors du retour aux saisons automatiques.', () =>
            this.seasonsService.resumeAutomatic(code, dto.password),
        );
    }

    @Post(':code/club-leaderboard')
    getClubRanking(
        @Param('code') code: string,
        @Body() dto: TrainingStatsQueryDto,
    ): Promise<TrainingClubRankingDto> {
        return runGuarded(
            this.logger,
            'Erreur lors de la récupération du classement du club.',
            () => this.leaderboardService.getClubRankingForAdmin(code, dto.password, dto.seasonId),
        );
    }

    @Post(':code/members/:memberId/stats')
    getMemberStats(
        @Param('code') code: string,
        @UuidParam('memberId') memberId: string,
        @Body() dto: TrainingStatsQueryDto,
    ): Promise<TrainingMemberStatsDto> {
        return runGuarded(this.logger, 'Erreur lors de la récupération des statistiques.', () =>
            this.statsService.getMemberStatsForAdmin(code, dto.password, memberId, dto.seasonId),
        );
    }
}
