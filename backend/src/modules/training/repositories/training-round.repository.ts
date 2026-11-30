import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, UpdateResult } from 'typeorm';
import { TrainingRound } from 'src/entities/training-round.entity';
import { MatchStatus } from 'src/enum/status.enum';
import { TrainingRoundStatus } from 'src/enum/training.enum';

const MATCH_TEAM_RELATIONS = {
    matches: {
        teamA: { members: { participant: true } },
        teamB: { members: { participant: true } },
    },
} as const;

@Injectable()
export class TrainingRoundRepository {
    constructor(
        @InjectRepository(TrainingRound)
        private readonly repo: Repository<TrainingRound>,
    ) {}

    create(data: Partial<TrainingRound>): TrainingRound {
        return this.repo.create(data);
    }

    save(round: Partial<TrainingRound>): Promise<TrainingRound> {
        return this.repo.save(round as TrainingRound);
    }

    findLatestBySession(sessionId: string): Promise<TrainingRound | null> {
        return this.repo.findOne({
            where: { session: { id: sessionId } },
            order: { roundNumber: 'DESC', matches: { createdAt: 'ASC' } },
            relations: MATCH_TEAM_RELATIONS,
        });
    }

    findBySessionAndNumber(sessionId: string, roundNumber: number): Promise<TrainingRound | null> {
        return this.repo.findOne({
            where: { session: { id: sessionId }, roundNumber },
            order: { matches: { createdAt: 'ASC' } },
            relations: MATCH_TEAM_RELATIONS,
        });
    }

    closeRound(roundId: string): Promise<UpdateResult> {
        return this.repo.update(roundId, { status: TrainingRoundStatus.CLOSED });
    }

    /**
     * Deletes a round (its matches and teams go with it, ON DELETE CASCADE) only if none of its
     * matches has begun. The check is in the DELETE itself: a match a player starts in between
     * keeps the round. Returns whether the round was deleted.
     */
    async deleteRoundIfUnstarted(roundId: string): Promise<boolean> {
        const result = await this.repo
            .createQueryBuilder()
            .delete()
            .from(TrainingRound)
            .where('id = :roundId', { roundId })
            .andWhere(
                `NOT EXISTS (
                    SELECT 1 FROM training_match
                    WHERE training_match.round_id = :roundId
                      AND training_match."isBye" = false
                      AND training_match.status != :pending
                )`,
                { pending: MatchStatus.PENDING },
            )
            .execute();
        return (result.affected ?? 0) > 0;
    }

    reopenRound(roundId: string): Promise<UpdateResult> {
        return this.repo.update(roundId, { status: TrainingRoundStatus.OPEN });
    }

    /** Its matches and its teams go with it (ON DELETE CASCADE). */
    async deleteRound(roundId: string): Promise<void> {
        await this.repo.delete(roundId);
    }

    findAllBySession(sessionId: string): Promise<TrainingRound[]> {
        return this.repo.find({
            where: { session: { id: sessionId } },
            order: { roundNumber: 'ASC', matches: { createdAt: 'ASC' } },
            relations: MATCH_TEAM_RELATIONS,
        });
    }
}
