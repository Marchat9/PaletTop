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
import { idParam, TRAINING_NOT_FOUND, SESSION_NOT_FOUND } from './super-admin-id.pipe';
import { ConfigService } from '@nestjs/config';
import { runGuarded } from 'src/utils/run-guarded.util';
import { SuperAdminConfig } from 'src/config/super-admin.config';
import { TrainingRepository } from 'src/modules/training/repositories/training.repository';
import {
    SuperAdminTrainingMemberRowDto,
    SuperAdminTrainingOverviewDto,
    SuperAdminTrainingRankingResultDto,
    SuperAdminTrainingSessionDetailDto,
    SuperAdminTrainingSessionRowDto,
} from './responses/super-admin-training-detail.dto';
import {
    SuperAdminTrainingSummaryDto,
    toSuperAdminTrainingSummaryDto,
} from './responses/super-admin-training-summary.dto';
import { SuperAdminActionDto } from './dto/super-admin-action.dto';
import { SuperAdminIdsDto } from './dto/super-admin-ids.dto';
import { SuperAdminResourcePasswordDto } from './dto/super-admin-resource-password.dto';
import { SuperAdminTrainingRankingDto } from './dto/super-admin-training-ranking.dto';
import { SuperAdminTrainingSearchDto } from './dto/super-admin-training-search.dto';
import { SuperAdminSessionCancelDto } from './dto/super-admin-session-cancel.dto';
import { SuperAdminSessionForceCloseDto } from './dto/super-admin-session-force-close.dto';
import { SuperAdminSessionRestoreDto } from './responses/super-admin-session-restore.dto';
import { SuperAdminTrainingDetailService } from './super-admin-training-detail.service';
import { SuperAdminTrainingSessionsService } from './super-admin-training-sessions.service';
import { PaginatedDto } from './responses/paginated.dto';
import { SuperAdminAuthGuard } from './super-admin-auth.guard';
import { AdminPasswordService } from 'src/modules/admin-password/admin-password.service';

@Controller('super-admin/trainings')
@UseGuards(SuperAdminAuthGuard)
export class SuperAdminTrainingsController {
    private readonly logger = new Logger(SuperAdminTrainingsController.name);
    private readonly maxPageSize: number;

    constructor(
        private readonly trainingRepo: TrainingRepository,
        private readonly adminPassword: AdminPasswordService,
        private readonly sessionsService: SuperAdminTrainingSessionsService,
        readonly configService: ConfigService,
        private readonly detailService: SuperAdminTrainingDetailService,
        private readonly notifications: NotificationService,
    ) {
        this.maxPageSize = configService.getOrThrow<SuperAdminConfig>('superAdmin').maxPageSize;
    }

    @Post('search')
    @HttpCode(HttpStatus.OK)
    search(
        @Body() dto: SuperAdminTrainingSearchDto,
    ): Promise<PaginatedDto<SuperAdminTrainingSummaryDto>> {
        return runGuarded(
            this.logger,
            'Erreur lors de la recherche des entraînements.',
            async () => {
                const pageSize = Math.min(dto.pageSize, this.maxPageSize);
                const { items, total } = await this.trainingRepo.searchForAdmin({
                    page: dto.page,
                    pageSize,
                    search: dto.search,
                    sortBy: dto.sortBy,
                    sortDir: dto.sortDir,
                });
                return { items: items.map(toSuperAdminTrainingSummaryDto), total };
            },
        );
    }

    @Post(':id/detail')
    @HttpCode(HttpStatus.OK)
    detail(
        @Param('id', idParam(TRAINING_NOT_FOUND)) id: string,
        @Body() _dto: SuperAdminActionDto,
    ): Promise<SuperAdminTrainingOverviewDto> {
        return runGuarded(this.logger, "Erreur lors de la récupération de l'entraînement.", () =>
            this.detailService.getOverview(id),
        );
    }

    @Post(':id/sessions')
    @HttpCode(HttpStatus.OK)
    sessions(
        @Param('id', idParam(TRAINING_NOT_FOUND)) id: string,
        @Body() _dto: SuperAdminActionDto,
    ): Promise<SuperAdminTrainingSessionRowDto[]> {
        return runGuarded(this.logger, 'Erreur lors de la récupération des séances.', () =>
            this.detailService.getSessions(id),
        );
    }

    @Post('sessions/:sessionId/detail')
    @HttpCode(HttpStatus.OK)
    sessionDetail(
        @Param('sessionId', idParam(SESSION_NOT_FOUND)) sessionId: string,
        @Body() _dto: SuperAdminActionDto,
    ): Promise<SuperAdminTrainingSessionDetailDto> {
        return runGuarded(this.logger, 'Erreur lors de la récupération de la séance.', () =>
            this.detailService.getSessionDetail(sessionId),
        );
    }

    @Post(':id/members')
    @HttpCode(HttpStatus.OK)
    members(
        @Param('id', idParam(TRAINING_NOT_FOUND)) id: string,
        @Body() _dto: SuperAdminActionDto,
    ): Promise<SuperAdminTrainingMemberRowDto[]> {
        return runGuarded(this.logger, 'Erreur lors de la récupération des membres.', () =>
            this.detailService.getMembers(id),
        );
    }

    @Post(':id/ranking')
    @HttpCode(HttpStatus.OK)
    ranking(
        @Param('id', idParam(TRAINING_NOT_FOUND)) id: string,
        @Body() dto: SuperAdminTrainingRankingDto,
    ): Promise<SuperAdminTrainingRankingResultDto> {
        return runGuarded(this.logger, 'Erreur lors de la récupération du classement.', () =>
            this.detailService.getRanking(id, dto.sessionId),
        );
    }

    @Post('delete')
    @HttpCode(HttpStatus.OK)
    delete(@Body() dto: SuperAdminIdsDto, @ClientIp() ip: string): Promise<void> {
        return runGuarded(
            this.logger,
            'Erreur lors de la suppression des entraînements.',
            async () => {
                const names = await this.trainingRepo.findNamesByIds(dto.ids);
                await this.trainingRepo.deleteMany(dto.ids);
                if (names.length) {
                    this.notifications.publish({
                        type: NotificationEventType.ENTITY_DELETED,
                        ip,
                        entity: 'training',
                        names,
                    });
                }
            },
        );
    }

    @Post(':id/password')
    @HttpCode(HttpStatus.OK)
    resetPassword(
        @Param('id', idParam(TRAINING_NOT_FOUND)) id: string,
        @Body() dto: SuperAdminResourcePasswordDto,
        @ClientIp() ip: string,
    ): Promise<void> {
        return runGuarded(
            this.logger,
            'Erreur lors de la réinitialisation du mot de passe.',
            async () => {
                await this.trainingRepo.updateAdminPassword(
                    id,
                    await this.adminPassword.hash(dto.newPassword),
                );
                const [name] = await this.trainingRepo.findNamesByIds([id]);
                this.notifications.publish({
                    type: NotificationEventType.ADMIN_PASSWORD_CHANGED,
                    ip,
                    entity: 'training',
                    name: name ?? id,
                });
            },
        );
    }

    @Post('sessions/:sessionId/force-close')
    @HttpCode(HttpStatus.OK)
    forceCloseSession(
        @Param('sessionId', idParam(SESSION_NOT_FOUND)) sessionId: string,
        @Body() dto: SuperAdminSessionForceCloseDto,
    ): Promise<void> {
        return runGuarded(this.logger, 'Erreur lors de la clôture de la séance.', () =>
            this.sessionsService.forceClose(sessionId, dto.pendingMatches),
        );
    }

    @Post('sessions/:sessionId/cancel')
    @HttpCode(HttpStatus.OK)
    cancelSession(
        @Param('sessionId', idParam(SESSION_NOT_FOUND)) sessionId: string,
        @Body() dto: SuperAdminSessionCancelDto,
    ): Promise<void> {
        return runGuarded(this.logger, "Erreur lors de l'annulation de la séance.", () =>
            this.sessionsService.cancel(sessionId, dto.confirmationCode),
        );
    }

    @Post('sessions/:sessionId/restore')
    @HttpCode(HttpStatus.OK)
    restoreSession(
        @Param('sessionId', idParam(SESSION_NOT_FOUND)) sessionId: string,
        @Body() _dto: SuperAdminActionDto,
    ): Promise<SuperAdminSessionRestoreDto> {
        return runGuarded(this.logger, 'Erreur lors du rétablissement de la séance.', async () => ({
            status: await this.sessionsService.restore(sessionId),
        }));
    }
}
