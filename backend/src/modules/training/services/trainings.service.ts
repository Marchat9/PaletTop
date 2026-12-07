import { NotificationEventType } from 'src/modules/notifications/notification-event.types';
import { NotificationService } from 'src/modules/notifications/notification.service';
import { ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { Training } from 'src/entities/training.entity';
import { TrainingMember } from 'src/entities/training-member.entity';
import { TrainingParticipant } from 'src/entities/training-participant.entity';
import { AddTrainingMemberDto } from '../dto/add-training-member.dto';
import { CreateTrainingDto } from '../dto/create-training.dto';
import { RenameTrainingMemberDto } from '../dto/rename-training-member.dto';
import { SetTrainingAdminMemberDto } from '../dto/set-training-admin-member.dto';
import { UpdateTrainingDto } from '../dto/update-training.dto';
import { TrainingMemberRepository } from '../repositories/training-member.repository';
import { TrainingRepository } from '../repositories/training.repository';
import { TrainingSessionRepository } from '../repositories/training-session.repository';
import {
    AdminTrainingDto,
    TrainingMemberDto,
    toAdminTrainingDto,
    toTrainingMemberDto,
} from '../responses/admin-training.dto';
import { TrainingRealtimeGateway } from '../training-realtime.gateway';
import { TrainingAuthService } from './training-auth.service';
import { sameName } from '../utils/same-name.utils';
import { generateNumericCode } from 'src/utils/numeric-code.util';
import { TrainingClubRankingCache } from './training-club-ranking-cache.service';
import { TrainingLeaderboardService } from './training-leaderboard.service';
import { AdminPasswordService } from 'src/modules/admin-password/admin-password.service';

@Injectable()
export class TrainingsService {
    private readonly logger = new Logger(TrainingsService.name);

    constructor(
        private readonly trainingRepo: TrainingRepository,
        private readonly trainingMemberRepo: TrainingMemberRepository,
        private readonly trainingSessionRepo: TrainingSessionRepository,
        private readonly trainingAuthService: TrainingAuthService,
        private readonly trainingLeaderboardService: TrainingLeaderboardService,
        private readonly trainingRealtimeGateway: TrainingRealtimeGateway,
        @InjectDataSource() private readonly dataSource: DataSource,
        private readonly adminPassword: AdminPasswordService,
        private readonly clubRankingCache: TrainingClubRankingCache,
        private readonly notifications: NotificationService,
    ) {}

    /** `ip` is the caller's, only to tell the super-admin where a creation comes from. */
    async create(dto: CreateTrainingDto, ip?: string): Promise<AdminTrainingDto> {
        const training = this.trainingRepo.create({
            code: dto.code,
            name: dto.name,
            description: dto.description,
            adminPassword: await this.adminPassword.hash(dto.adminPassword),
        });
        const saved = await this.trainingRepo.save(training);
        this.logger.log(`Training created: ${saved.code}`);
        this.notifications.publish({
            type: NotificationEventType.TRAINING_CLUB_CREATED,
            ip,
            name: saved.name,
        });
        return toAdminTrainingDto(saved);
    }

    async authenticateAdmin(code: string, password: string): Promise<AdminTrainingDto> {
        const training = await this.trainingAuthService.findWithAdminAuth(code, password, true);
        return toAdminTrainingDto(training);
    }

    async update(code: string, dto: UpdateTrainingDto): Promise<AdminTrainingDto> {
        const training = await this.trainingAuthService.findWithAdminAuth(code, dto.password, true);
        if (dto.name !== undefined) training.name = dto.name;
        if (dto.description !== undefined) training.description = dto.description;
        const saved = await this.trainingRepo.save(training);
        this.logger.log(`Training ${code} updated`);
        return toAdminTrainingDto(saved);
    }

    async addMember(code: string, dto: AddTrainingMemberDto): Promise<AdminTrainingDto> {
        const training = await this.trainingAuthService.findWithAdminAuth(code, dto.password, true);
        this.assertNameAvailable(training, dto.name);
        const member = this.trainingMemberRepo.create({
            training,
            name: dto.name,
            code: await this.drawMemberCode(training),
        });
        const saved = await this.trainingMemberRepo.save(member);
        training.members = [...training.members, saved];
        this.clubRankingCache.invalidate(training.id);
        this.logger.log(`Member '${saved.name}' added to training '${code}'`);
        return toAdminTrainingDto(training);
    }

    /**
     * Renames a member while keeping its history: the member row stays the same, so do the links
     * to its past sessions. The name is copied on each participation at check-in (and read from
     * there by sessions, teams, matches and leaderboards): every participation is renamed too, past
     * sessions included, otherwise they would keep showing the old name.
     */
    async renameMember(
        code: string,
        memberId: string,
        dto: RenameTrainingMemberDto,
    ): Promise<AdminTrainingDto> {
        const training = await this.trainingAuthService.findWithAdminAuth(code, dto.password, true);
        const member = this.findMemberOrThrow(training, memberId);
        const previousName = member.name;
        this.assertNameAvailable(training, dto.name, member.id);

        await this.dataSource.transaction(async (manager) => {
            await manager.update(TrainingMember, member.id, { name: dto.name });
            await manager
                .createQueryBuilder()
                .update(TrainingParticipant)
                .set({ name: dto.name })
                .where('member_id = :memberId', { memberId: member.id })
                .execute();
        });
        member.name = dto.name;
        this.clubRankingCache.invalidate(training.id);
        this.logger.log(`Member '${previousName}' renamed to '${dto.name}' in training '${code}'`);

        await this.broadcastRenameToOpenSessions(member.id);
        return toAdminTrainingDto(training);
    }

    async removeMember(
        code: string,
        memberId: string,
        password: string,
    ): Promise<AdminTrainingDto> {
        const training = await this.trainingAuthService.findWithAdminAuth(code, password, true);
        const member = this.findMemberOrThrow(training, memberId);
        // Filter BEFORE remove(): TypeORM clears the id of the entity in memory once it is deleted,
        // so comparing .id afterwards no longer works (always undefined).
        training.members = training.members.filter((m) => m.id !== memberId);
        await this.trainingMemberRepo.remove(member);
        this.clubRankingCache.invalidate(training.id);
        // The database has cleared the link (ON DELETE SET NULL): same thing in the response.
        if (training.adminMemberId === memberId) {
            training.adminMemberId = null;
        }
        this.logger.log(`Member '${member.name}' removed from training '${code}'`);
        return toAdminTrainingDto(training);
    }

    /**
     * Draws a new code for a member, e.g. once theirs has leaked. Only future check-ins use it: a
     * member already present in an open session keeps playing with the code of that session.
     * Only this member is returned: nothing else of the club changes.
     */
    async regenerateMemberCode(
        code: string,
        memberId: string,
        password: string,
    ): Promise<TrainingMemberDto> {
        const training = await this.trainingAuthService.findWithAdminAuth(code, password, true);
        const member = this.findMemberOrThrow(training, memberId);
        // The current code is excluded too: a regeneration must change it.
        const newCode = await this.drawMemberCode(training);

        await this.trainingMemberRepo.save({ id: member.id, code: newCode });
        member.code = newCode;
        this.logger.log(`Code of member '${member.name}' regenerated in training '${code}'`);
        return toTrainingMemberDto(member);
    }

    async setAdminMember(code: string, dto: SetTrainingAdminMemberDto): Promise<AdminTrainingDto> {
        const training = await this.trainingAuthService.findWithAdminAuth(code, dto.password, true);
        const memberId = dto.memberId ?? null;
        if (memberId) {
            this.findMemberOrThrow(training, memberId);
        }

        await this.trainingRepo.setAdminMember(training.id, memberId);
        training.adminMemberId = memberId;
        this.logger.log(
            memberId
                ? `Member ${memberId} set as the admin player of training '${code}'`
                : `Admin player cleared in training '${code}'`,
        );
        return toAdminTrainingDto(training);
    }

    /**
     * A code used by no member of the club, nor by any participant of its open sessions: after a
     * regeneration, the member keeps playing an open session with their old code, which must not
     * be handed to another member who would then fail to check in (codes are unique per session).
     */
    private async drawMemberCode(training: Training): Promise<string> {
        const openParticipantCodes = await this.trainingSessionRepo.findOpenParticipantCodes(
            training.id,
        );
        return generateNumericCode([
            ...training.members.map((m) => m.code),
            ...openParticipantCodes,
        ]);
    }

    private findMemberOrThrow(training: Training, memberId: string): TrainingMember {
        const member = training.members.find((m) => m.id === memberId);
        if (!member) {
            this.logger.warn(`Member ${memberId} not found in training '${training.code}'`);
            throw new NotFoundException('Membre introuvable pour cet entraînement.');
        }
        return member;
    }

    private assertNameAvailable(training: Training, name: string, ignoredMemberId?: string): void {
        const homonym = training.members.find(
            (m) => m.id !== ignoredMemberId && sameName(m.name, name),
        );
        if (homonym) {
            this.logger.warn(
                `Member name '${name}' refused in training '${training.code}': '${homonym.name}' already exists`,
            );
            throw new ConflictException('Un membre porte déjà ce nom dans ce club.');
        }
    }

    /**
     * Sessions still being played show the new name right away, on the admin screen as on the
     * players' phones. Closed sessions read it on their next load. The teams of the current round
     * keep the old name until the next round: rounds are not broadcast again.
     *
     * The rename is already committed: a broadcast failure is logged, not reported to the admin.
     */
    private async broadcastRenameToOpenSessions(memberId: string): Promise<void> {
        try {
            const sessionCodes = await this.trainingSessionRepo.findOpenCodesWithMember(memberId);
            for (const sessionCode of sessionCodes) {
                const session = await this.trainingSessionRepo.findByCodeOrThrow(sessionCode);
                this.trainingRealtimeGateway.emitSessionUpdatedFrom(session);
                const leaderboard = await this.trainingLeaderboardService.getLeaderboardBySessionId(
                    session.id,
                );
                this.trainingRealtimeGateway.emitLeaderboardUpdated(sessionCode, leaderboard);
            }
        } catch (error: unknown) {
            this.logger.error(`Rename broadcast failed for member ${memberId}`, error);
        }
    }
}
