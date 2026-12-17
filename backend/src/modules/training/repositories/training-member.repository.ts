import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TrainingMember } from 'src/entities/training-member.entity';

@Injectable()
export class TrainingMemberRepository {
    constructor(
        @InjectRepository(TrainingMember)
        private readonly repo: Repository<TrainingMember>,
    ) {}

    create(data: Partial<TrainingMember>): TrainingMember {
        return this.repo.create(data);
    }

    save(member: Partial<TrainingMember>): Promise<TrainingMember> {
        return this.repo.save(member as TrainingMember);
    }

    findById(id: string): Promise<TrainingMember | null> {
        return this.repo.findOne({ where: { id }, relations: { training: true } });
    }

    /** A club member by their 4-digit code, which is unique within the club only. */
    findByTrainingAndCode(trainingId: string, code: string): Promise<TrainingMember | null> {
        return this.repo.findOne({ where: { training: { id: trainingId }, code } });
    }

    findByTraining(trainingId: string): Promise<TrainingMember[]> {
        return this.repo.find({ where: { training: { id: trainingId } } });
    }

    countByTraining(trainingId: string): Promise<number> {
        return this.repo.countBy({ training: { id: trainingId } });
    }

    async remove(member: TrainingMember): Promise<void> {
        await this.repo.remove(member);
    }
}
