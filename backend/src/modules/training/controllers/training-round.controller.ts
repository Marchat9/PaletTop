import { Body, Controller, Delete, Get, Logger, Param, ParseIntPipe, Post } from '@nestjs/common';
import { runGuarded } from 'src/utils/run-guarded.util';
import { CancelTrainingRoundDto } from '../dto/cancel-training-round.dto';
import { TrainingPasswordDto } from '../dto/training-password.dto';
import { TrainingRoundCancelledDto, TrainingRoundDto } from '../responses/training-round.dto';
import { TrainingRoundsService } from '../services/training-rounds.service';

@Controller('trainings/sessions/:sessionCode/rounds')
export class TrainingRoundController {
    private readonly logger = new Logger(TrainingRoundController.name);

    constructor(private readonly roundsService: TrainingRoundsService) {}

    @Post()
    generate(
        @Param('sessionCode') sessionCode: string,
        @Body() dto: TrainingPasswordDto,
    ): Promise<TrainingRoundDto> {
        return runGuarded(
            this.logger,
            'Erreur lors de la génération du round.',
            () => this.roundsService.generateNextRound(sessionCode, dto.password),
            {
                // Net against two concurrent generations for the same session: the loser of the
                // unique (session, round number) constraint gets a clean 409.
                pgErrorMessages: {
                    '23505': 'Un round est déjà en cours de génération pour cette séance.',
                },
            },
        );
    }

    // Only the latest round can be cancelled: going further back would mean playing the rounds
    // again.
    @Delete('last')
    cancelLast(
        @Param('sessionCode') sessionCode: string,
        @Body() dto: CancelTrainingRoundDto,
    ): Promise<TrainingRoundCancelledDto> {
        return runGuarded(this.logger, "Erreur lors de l'annulation du round.", () =>
            this.roundsService.cancelLastRound(
                sessionCode,
                dto.password,
                dto.confirmLoseScores === true,
            ),
        );
    }

    @Get()
    listAll(@Param('sessionCode') sessionCode: string): Promise<TrainingRoundDto[]> {
        return runGuarded(this.logger, 'Erreur lors de la récupération des rounds.', () =>
            this.roundsService.listRounds(sessionCode),
        );
    }

    @Get(':roundNumber')
    get(
        @Param('sessionCode') sessionCode: string,
        @Param('roundNumber', ParseIntPipe) roundNumber: number,
    ): Promise<TrainingRoundDto> {
        return runGuarded(this.logger, 'Erreur lors de la récupération du round.', () =>
            this.roundsService.getRound(sessionCode, roundNumber),
        );
    }
}
