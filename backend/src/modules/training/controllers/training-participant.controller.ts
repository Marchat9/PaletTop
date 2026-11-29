import { Controller, Get, Logger, Param, Query } from '@nestjs/common';
import { runGuarded } from 'src/utils/run-guarded.util';
import { TrainingOwnStatsQueryDto } from '../dto/training-own-stats-query.dto';
import { TrainingCurrentMatchDto } from '../responses/training-current-match.dto';
import { TrainingMemberStatsDto } from '../responses/training-member-stats.dto';
import { TrainingMatchDto } from '../responses/training-round.dto';
import { TrainingParticipantViewService } from '../services/training-participant-view.service';
import { TrainingStatsService } from '../services/training-stats.service';

@Controller('trainings/sessions/:sessionCode/participants/:participantCode')
export class TrainingParticipantController {
    private readonly logger = new Logger(TrainingParticipantController.name);

    constructor(
        private readonly participantViewService: TrainingParticipantViewService,
        private readonly statsService: TrainingStatsService,
    ) {}

    @Get('current-match')
    getCurrentMatch(
        @Param('sessionCode') sessionCode: string,
        @Param('participantCode') participantCode: string,
    ): Promise<TrainingCurrentMatchDto> {
        return runGuarded(this.logger, 'Erreur lors de la récupération du match en cours.', () =>
            this.participantViewService.getCurrentMatch(sessionCode, participantCode),
        );
    }

    @Get('history')
    getHistory(
        @Param('sessionCode') sessionCode: string,
        @Param('participantCode') participantCode: string,
    ): Promise<TrainingMatchDto[]> {
        return runGuarded(this.logger, "Erreur lors de la récupération de l'historique.", () =>
            this.participantViewService.getHistory(sessionCode, participantCode),
        );
    }

    /** The participant's own statistics: the member comes from the participant code only. */
    @Get('stats')
    getOwnStats(
        @Param('sessionCode') sessionCode: string,
        @Param('participantCode') participantCode: string,
        @Query() query: TrainingOwnStatsQueryDto,
    ): Promise<TrainingMemberStatsDto> {
        return runGuarded(this.logger, 'Erreur lors de la récupération des statistiques.', () =>
            this.statsService.getOwnStats(sessionCode, participantCode, query.seasonId),
        );
    }
}
