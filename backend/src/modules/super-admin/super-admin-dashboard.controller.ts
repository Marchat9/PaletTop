import { Body, Controller, HttpCode, HttpStatus, Logger, Post, UseGuards } from '@nestjs/common';
import { runGuarded } from 'src/utils/run-guarded.util';
import { SuperAdminDashboardRequestDto } from './dto/super-admin-dashboard.dto';
import { SuperAdminDashboardDto } from './responses/super-admin-dashboard.dto';
import { SuperAdminAuthGuard } from './super-admin-auth.guard';
import { SuperAdminDashboardService } from './super-admin-dashboard.service';

@Controller('super-admin/dashboard')
@UseGuards(SuperAdminAuthGuard)
export class SuperAdminDashboardController {
    private readonly logger = new Logger(SuperAdminDashboardController.name);

    constructor(private readonly dashboardService: SuperAdminDashboardService) {}

    @Post()
    @HttpCode(HttpStatus.OK)
    dashboard(@Body() _dto: SuperAdminDashboardRequestDto): Promise<SuperAdminDashboardDto> {
        return runGuarded(this.logger, 'Erreur lors du chargement du tableau de bord.', () =>
            this.dashboardService.getDashboard(),
        );
    }
}
