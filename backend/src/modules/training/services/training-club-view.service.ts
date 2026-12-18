import { Injectable, Logger } from '@nestjs/common';
import { TrainingSessionStatus } from 'src/enum/training.enum';
import { TrainingSessionRepository } from '../repositories/training-session.repository';
import {
    TrainingClubViewDto,
    TrainingClubViewSessionDto,
} from '../responses/training-club-view.dto';
import { TrainingClubMemberResolver } from './training-club-member-resolver.service';
import { TrainingStatsService } from './training-stats.service';

@Injectable()
export class TrainingClubViewService {
    private readonly logger = new Logger(TrainingClubViewService.name);

    constructor(
        private readonly clubMemberResolver: TrainingClubMemberResolver,
        private readonly sessionRepo: TrainingSessionRepository,
        private readonly statsService: TrainingStatsService,
    ) {}

    /** The sessions of the club, each reduced to what concerns the member behind `memberCode`. */
    async getClubView(clubCode: string, memberCode: string): Promise<TrainingClubViewDto> {
        const { training, member } = await this.clubMemberResolver.resolveClubMember(
            clubCode,
            memberCode,
        );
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

        // The access log already says who asked for which club: this one is only for debugging.
        this.logger.debug(`Club view of training ${training.code} served to member ${member.id}`);
        return {
            clubName: training.name,
            memberId: member.id,
            memberName: member.name,
            sessions: ordered,
        };
    }
}
