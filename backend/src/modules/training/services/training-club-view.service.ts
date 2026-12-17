import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Training } from 'src/entities/training.entity';
import { TrainingMember } from 'src/entities/training-member.entity';
import { TrainingSessionStatus } from 'src/enum/training.enum';
import { TrainingMemberRepository } from '../repositories/training-member.repository';
import { TrainingSessionRepository } from '../repositories/training-session.repository';
import { TrainingRepository } from '../repositories/training.repository';
import {
    TrainingClubViewDto,
    TrainingClubViewSessionDto,
} from '../responses/training-club-view.dto';
import { TrainingStatsService } from './training-stats.service';

/** Same answer whatever is wrong, so that club or member codes cannot be told apart by trying. */
const INVALID_CODES_MESSAGE = 'Code club ou code joueur incorrect.';

/** A club member and the club behind a pair of codes. */
interface ClubMember {
    training: Training;
    member: TrainingMember;
}

@Injectable()
export class TrainingClubViewService {
    private readonly logger = new Logger(TrainingClubViewService.name);

    constructor(
        private readonly trainingRepo: TrainingRepository,
        private readonly memberRepo: TrainingMemberRepository,
        private readonly sessionRepo: TrainingSessionRepository,
        private readonly statsService: TrainingStatsService,
    ) {}

    /** The sessions of the club, each reduced to what concerns the member behind `memberCode`. */
    async getClubView(clubCode: string, memberCode: string): Promise<TrainingClubViewDto> {
        const { training, member } = await this.resolveMember(clubCode, memberCode);
        const [sessions, stats] = await Promise.all([
            this.sessionRepo.findByTrainingForClubView(training.id),
            this.statsService.getMemberStats(training, member.id, 'all'),
        ]);
        const resultByCode = new Map(stats.history.map((line) => [line.sessionCode, line]));

        const lines = sessions
            .filter((session) => session.status !== TrainingSessionStatus.CANCELLED)
            .map((session): TrainingClubViewSessionDto => {
                const participant = session.participants.find(
                    (candidate) => candidate.member?.id === member.id,
                );
                const line = participant ? resultByCode.get(session.code) : undefined;
                return {
                    code: session.code,
                    name: session.name,
                    date: session.date.toISOString(),
                    status: session.status,
                    participated: !!participant,
                    participantCode: participant?.code ?? null,
                    result: line
                        ? { played: line.played, wins: line.wins, losses: line.losses }
                        : null,
                };
            });
        // Open sessions first; the repository order (most recent first) is kept within each group.
        const isOpen = (line: TrainingClubViewSessionDto) =>
            line.status === TrainingSessionStatus.OPEN;
        const ordered = [...lines.filter(isOpen), ...lines.filter((line) => !isOpen(line))];

        this.logger.log(`Club view of training ${training.code} served to member ${member.id}`);
        return {
            clubName: training.name,
            memberId: member.id,
            memberName: member.name,
            sessions: ordered,
        };
    }

    /** Club then member, with one message for every failure (the player code is never logged). */
    private async resolveMember(clubCode: string, memberCode: string): Promise<ClubMember> {
        const code = clubCode.trim().toUpperCase();
        const training = await this.trainingRepo.findByCode(code);
        const member = training
            ? await this.memberRepo.findByTrainingAndCode(training.id, memberCode.trim())
            : null;
        if (!training || !member) {
            this.logger.warn(`Club view refused for club code ${code}`);
            throw new NotFoundException(INVALID_CODES_MESSAGE);
        }
        return { training, member };
    }
}
