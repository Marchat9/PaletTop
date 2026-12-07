import { ClientIp } from 'src/decorators/client-ip.decorator';
import { Body, Controller, Delete, Logger, Param, Patch, Post, Put } from '@nestjs/common';
import { runGuarded } from 'src/utils/run-guarded.util';
import { UuidParam } from 'src/decorators/uuid-param.decorator';
import { AddTrainingMemberDto } from '../dto/add-training-member.dto';
import { CreateTrainingDto } from '../dto/create-training.dto';
import { RenameTrainingMemberDto } from '../dto/rename-training-member.dto';
import { SetTrainingAdminMemberDto } from '../dto/set-training-admin-member.dto';
import { TrainingAdminAccessDto } from '../dto/training-admin-access.dto';
import { TrainingPasswordDto } from '../dto/training-password.dto';
import { UpdateTrainingDto } from '../dto/update-training.dto';
import { AdminTrainingDto, TrainingMemberDto } from '../responses/admin-training.dto';
import { TrainingsService } from '../services/trainings.service';

@Controller('trainings')
export class TrainingController {
    private readonly logger = new Logger(TrainingController.name);

    constructor(private readonly trainingsService: TrainingsService) {}

    @Post()
    create(@Body() dto: CreateTrainingDto, @ClientIp() ip: string): Promise<AdminTrainingDto> {
        return runGuarded(
            this.logger,
            "Erreur interne lors de la création de l'entraînement.",
            () => this.trainingsService.create(dto, ip),
            { pgErrorMessages: { '23505': "Le code d'entraînement existe déjà." } },
        );
    }

    @Post('admin-access')
    adminAccess(@Body() dto: TrainingAdminAccessDto): Promise<AdminTrainingDto> {
        return runGuarded(this.logger, "Erreur lors de l'accès administrateur.", () =>
            this.trainingsService.authenticateAdmin(dto.code, dto.password),
        );
    }

    @Patch(':code')
    update(@Param('code') code: string, @Body() dto: UpdateTrainingDto): Promise<AdminTrainingDto> {
        return runGuarded(this.logger, "Erreur lors de la mise à jour de l'entraînement.", () =>
            this.trainingsService.update(code, dto),
        );
    }

    @Post(':code/members')
    addMember(
        @Param('code') code: string,
        @Body() dto: AddTrainingMemberDto,
    ): Promise<AdminTrainingDto> {
        return runGuarded(this.logger, "Erreur lors de l'ajout du membre.", () =>
            this.trainingsService.addMember(code, dto),
        );
    }

    @Put(':code/admin-member')
    setAdminMember(
        @Param('code') code: string,
        @Body() dto: SetTrainingAdminMemberDto,
    ): Promise<AdminTrainingDto> {
        return runGuarded(this.logger, "Erreur lors du choix de l'admin joueur.", () =>
            this.trainingsService.setAdminMember(code, dto),
        );
    }

    @Patch(':code/members/:memberId')
    renameMember(
        @Param('code') code: string,
        @UuidParam('memberId') memberId: string,
        @Body() dto: RenameTrainingMemberDto,
    ): Promise<AdminTrainingDto> {
        return runGuarded(this.logger, 'Erreur lors du renommage du membre.', () =>
            this.trainingsService.renameMember(code, memberId, dto),
        );
    }

    @Post(':code/members/:memberId/regenerate-code')
    regenerateMemberCode(
        @Param('code') code: string,
        @UuidParam('memberId') memberId: string,
        @Body() dto: TrainingPasswordDto,
    ): Promise<TrainingMemberDto> {
        return runGuarded(this.logger, 'Erreur lors de la régénération du code du membre.', () =>
            this.trainingsService.regenerateMemberCode(code, memberId, dto.password),
        );
    }

    @Delete(':code/members/:memberId')
    removeMember(
        @Param('code') code: string,
        @UuidParam('memberId') memberId: string,
        @Body() dto: TrainingPasswordDto,
    ): Promise<AdminTrainingDto> {
        return runGuarded(this.logger, 'Erreur lors du retrait du membre.', () =>
            this.trainingsService.removeMember(code, memberId, dto.password),
        );
    }
}
