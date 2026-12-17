import { Body, Controller, Delete, Logger, Param, Patch, Post } from '@nestjs/common';
import { UuidParam } from 'src/decorators/uuid-param.decorator';
import { runGuarded } from 'src/utils/run-guarded.util';
import { CreateTrainingSeasonDto } from '../dto/create-training-season.dto';
import { TrainingPasswordDto } from '../dto/training-password.dto';
import { UpdateTrainingSeasonDto } from '../dto/update-training-season.dto';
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
    createSeason(
        @Param('code') code: string,
        @Body() dto: CreateTrainingSeasonDto,
    ): Promise<TrainingSeasonDto[]> {
        return runGuarded(this.logger, 'Erreur lors de la création de la saison.', () =>
            this.seasonsService.createSeason(code, dto.password, {
                name: dto.name,
                startsOn: dto.startsOn,
                endsOn: dto.endsOn,
            }),
        );
    }

    @Patch(':code/seasons/:seasonId')
    updateSeason(
        @Param('code') code: string,
        @UuidParam('seasonId') seasonId: string,
        @Body() dto: UpdateTrainingSeasonDto,
    ): Promise<TrainingSeasonDto[]> {
        return runGuarded(this.logger, 'Erreur lors de la modification de la saison.', () =>
            this.seasonsService.updateSeason(code, dto.password, seasonId, {
                name: dto.name,
                startsOn: dto.startsOn,
                endsOn: dto.endsOn,
            }),
        );
    }

    @Delete(':code/seasons/:seasonId')
    deleteSeason(
        @Param('code') code: string,
        @UuidParam('seasonId') seasonId: string,
        @Body() dto: TrainingPasswordDto,
    ): Promise<TrainingSeasonDto[]> {
        return runGuarded(this.logger, 'Erreur lors de la suppression de la saison.', () =>
            this.seasonsService.deleteSeason(code, dto.password, seasonId),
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
