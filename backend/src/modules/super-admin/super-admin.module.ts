import { Module } from '@nestjs/common';
import { TournamentsModule } from '../tournaments/tournaments.module';
import { TrainingModule } from '../training/training.module';
import { SuperAdminAppSettingsController } from './super-admin-app-settings.controller';
import { SuperAdminAuthGuard } from './super-admin-auth.guard';
import { SuperAdminClubsController } from './super-admin-clubs.controller';
import { SuperAdminClubsService } from './super-admin-clubs.service';
import { SuperAdminController } from './super-admin.controller';
import { SuperAdminService } from './super-admin.service';
import { SuperAdminDashboardController } from './super-admin-dashboard.controller';
import { SuperAdminDashboardService } from './super-admin-dashboard.service';
import { SuperAdminTournamentDetailService } from './super-admin-tournament-detail.service';
import { SuperAdminTournamentsController } from './super-admin-tournaments.controller';
import { SuperAdminTrainingDetailService } from './super-admin-training-detail.service';
import { SuperAdminTrainingSessionsService } from './super-admin-training-sessions.service';
import { SuperAdminTrainingsController } from './super-admin-trainings.controller';

@Module({
    imports: [TournamentsModule, TrainingModule],
    controllers: [
        SuperAdminController,
        SuperAdminTournamentsController,
        SuperAdminClubsController,
        SuperAdminTrainingsController,
        SuperAdminAppSettingsController,
        SuperAdminDashboardController,
    ],
    providers: [
        SuperAdminService,
        SuperAdminClubsService,
        SuperAdminTrainingSessionsService,
        SuperAdminTrainingDetailService,
        SuperAdminTournamentDetailService,
        SuperAdminDashboardService,
        SuperAdminAuthGuard,
    ],
})
export class SuperAdminModule {}
