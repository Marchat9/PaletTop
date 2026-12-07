import { ClientIp } from 'src/decorators/client-ip.decorator';
import { NotificationEventType } from 'src/modules/notifications/notification-event.types';
import { NotificationService } from 'src/modules/notifications/notification.service';
import {
    Body,
    Controller,
    HttpCode,
    HttpStatus,
    Logger,
    Param,
    Post,
    UseGuards,
} from '@nestjs/common';
import { idParam, TOURNAMENT_NOT_FOUND } from './super-admin-id.pipe';
import { ConfigService } from '@nestjs/config';
import { runGuarded } from 'src/utils/run-guarded.util';
import { SuperAdminConfig } from 'src/config/super-admin.config';
import { TournamentRepository } from 'src/modules/tournaments/repositories/tournament.repository';
import { SessionResponseDto } from 'src/modules/tournaments/responses/session.response';
import { SuperAdminActionDto } from './dto/super-admin-action.dto';
import { SuperAdminIdsDto } from './dto/super-admin-ids.dto';
import { SuperAdminResourcePasswordDto } from './dto/super-admin-resource-password.dto';
import { SuperAdminTournamentSearchDto } from './dto/super-admin-tournament-search.dto';
import { SuperAdminTournamentStatusDto } from './dto/super-admin-tournament-status.dto';
import { PaginatedDto } from './responses/paginated.dto';
import {
    SuperAdminTournamentConfigurationDto,
    SuperAdminTournamentOverviewDto,
    SuperAdminTournamentRankingDto,
    SuperAdminTournamentTeamRowDto,
} from './responses/super-admin-tournament-detail.dto';
import {
    SuperAdminTournamentSummaryDto,
    toSuperAdminTournamentSummaryDto,
} from './responses/super-admin-tournament-summary.dto';
import { SuperAdminAuthGuard } from './super-admin-auth.guard';
import { SuperAdminTournamentDetailService } from './super-admin-tournament-detail.service';
import { AdminPasswordService } from 'src/modules/admin-password/admin-password.service';

@Controller('super-admin/tournaments')
@UseGuards(SuperAdminAuthGuard)
export class SuperAdminTournamentsController {
    private readonly logger = new Logger(SuperAdminTournamentsController.name);
    private readonly maxPageSize: number;

    constructor(
        private readonly tournamentRepo: TournamentRepository,
        private readonly adminPassword: AdminPasswordService,
        readonly configService: ConfigService,
        private readonly detailService: SuperAdminTournamentDetailService,
        private readonly notifications: NotificationService,
    ) {
        this.maxPageSize = configService.getOrThrow<SuperAdminConfig>('superAdmin').maxPageSize;
    }

    @Post('search')
    @HttpCode(HttpStatus.OK)
    search(
        @Body() dto: SuperAdminTournamentSearchDto,
    ): Promise<PaginatedDto<SuperAdminTournamentSummaryDto>> {
        return runGuarded(this.logger, 'Erreur lors de la recherche des tournois.', async () => {
            const pageSize = Math.min(dto.pageSize, this.maxPageSize);
            const { items, total } = await this.tournamentRepo.searchForAdmin({
                page: dto.page,
                pageSize,
                search: dto.search,
                status: dto.status,
                mode: dto.mode,
                sortBy: dto.sortBy,
                sortDir: dto.sortDir,
            });
            const now = new Date();
            return {
                items: items.map((item) => toSuperAdminTournamentSummaryDto(item, now)),
                total,
            };
        });
    }

    @Post(':id/detail')
    @HttpCode(HttpStatus.OK)
    detail(
        @Param('id', idParam(TOURNAMENT_NOT_FOUND)) id: string,
        @Body() _dto: SuperAdminActionDto,
    ): Promise<SuperAdminTournamentOverviewDto> {
        return runGuarded(this.logger, 'Erreur lors de la récupération du tournoi.', () =>
            this.detailService.getOverview(id),
        );
    }

    @Post(':id/teams')
    @HttpCode(HttpStatus.OK)
    teams(
        @Param('id', idParam(TOURNAMENT_NOT_FOUND)) id: string,
        @Body() _dto: SuperAdminActionDto,
    ): Promise<SuperAdminTournamentTeamRowDto[]> {
        return runGuarded(this.logger, 'Erreur lors de la récupération des équipes.', () =>
            this.detailService.getTeams(id),
        );
    }

    @Post(':id/rounds')
    @HttpCode(HttpStatus.OK)
    rounds(
        @Param('id', idParam(TOURNAMENT_NOT_FOUND)) id: string,
        @Body() _dto: SuperAdminActionDto,
    ): Promise<SessionResponseDto[]> {
        return runGuarded(this.logger, 'Erreur lors de la récupération des parties.', () =>
            this.detailService.getRounds(id),
        );
    }

    @Post(':id/ranking')
    @HttpCode(HttpStatus.OK)
    ranking(
        @Param('id', idParam(TOURNAMENT_NOT_FOUND)) id: string,
        @Body() _dto: SuperAdminActionDto,
    ): Promise<SuperAdminTournamentRankingDto> {
        return runGuarded(this.logger, 'Erreur lors de la récupération du classement.', () =>
            this.detailService.getRanking(id),
        );
    }

    @Post(':id/configuration')
    @HttpCode(HttpStatus.OK)
    configuration(
        @Param('id', idParam(TOURNAMENT_NOT_FOUND)) id: string,
        @Body() _dto: SuperAdminActionDto,
    ): Promise<SuperAdminTournamentConfigurationDto> {
        return runGuarded(this.logger, 'Erreur lors de la récupération de la configuration.', () =>
            this.detailService.getConfiguration(id),
        );
    }

    @Post('delete')
    @HttpCode(HttpStatus.OK)
    delete(@Body() dto: SuperAdminIdsDto, @ClientIp() ip: string): Promise<void> {
        return runGuarded(this.logger, 'Erreur lors de la suppression des tournois.', async () => {
            const names = await this.tournamentRepo.findNamesByIds(dto.ids);
            await this.tournamentRepo.deleteMany(dto.ids);
            if (names.length) {
                this.notifications.publish({
                    type: NotificationEventType.ENTITY_DELETED,
                    ip,
                    entity: 'tournament',
                    names,
                });
            }
        });
    }

    @Post('status')
    @HttpCode(HttpStatus.OK)
    updateStatus(@Body() dto: SuperAdminTournamentStatusDto): Promise<void> {
        return runGuarded(this.logger, 'Erreur lors du changement de statut.', () =>
            this.tournamentRepo.updateStatusMany(dto.ids, dto.status),
        );
    }

    @Post(':id/password')
    @HttpCode(HttpStatus.OK)
    resetPassword(
        @Param('id', idParam(TOURNAMENT_NOT_FOUND)) id: string,
        @Body() dto: SuperAdminResourcePasswordDto,
        @ClientIp() ip: string,
    ): Promise<void> {
        return runGuarded(
            this.logger,
            'Erreur lors de la réinitialisation du mot de passe.',
            async () => {
                await this.tournamentRepo.updateAdminPassword(
                    id,
                    await this.adminPassword.hash(dto.newPassword),
                );
                const [name] = await this.tournamentRepo.findNamesByIds([id]);
                this.notifications.publish({
                    type: NotificationEventType.ADMIN_PASSWORD_CHANGED,
                    ip,
                    entity: 'tournament',
                    name: name ?? id,
                });
            },
        );
    }
}
