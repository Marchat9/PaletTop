import { Controller, Get, Logger, Param } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { runGuarded } from 'src/utils/run-guarded.util';
import { TrainingClubViewDto } from '../responses/training-club-view.dto';
import { TrainingClubViewService } from '../services/training-club-view.service';

/** The two codes are the only credentials: stricter than the global limit, per IP. */
export const CLUB_VIEW_THROTTLE = { limit: 30, ttl: 60_000 };

@Controller('trainings')
export class TrainingClubViewController {
    private readonly logger = new Logger(TrainingClubViewController.name);

    constructor(private readonly clubViewService: TrainingClubViewService) {}

    @Get(':clubCode/members/:memberCode/club-view')
    @Throttle({ default: CLUB_VIEW_THROTTLE })
    getClubView(
        @Param('clubCode') clubCode: string,
        @Param('memberCode') memberCode: string,
    ): Promise<TrainingClubViewDto> {
        return runGuarded(this.logger, 'Erreur lors de la récupération du club.', () =>
            this.clubViewService.getClubView(clubCode, memberCode),
        );
    }
}
