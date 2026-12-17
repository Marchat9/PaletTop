import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TrainingManualSeason } from 'src/entities/training-manual-season.entity';

@Injectable()
export class TrainingManualSeasonRepository {
    constructor(
        @InjectRepository(TrainingManualSeason)
        private readonly repo: Repository<TrainingManualSeason>,
    ) {}

    create(data: Partial<TrainingManualSeason>): TrainingManualSeason {
        return this.repo.create(data);
    }

    save(season: TrainingManualSeason): Promise<TrainingManualSeason> {
        return this.repo.save(season);
    }

    /** A custom season of this training, null when the id is unknown or belongs to another one. */
    findById(id: string, trainingId: string): Promise<TrainingManualSeason | null> {
        return this.repo.findOne({ where: { id, training: { id: trainingId } } });
    }

    async remove(season: TrainingManualSeason): Promise<void> {
        await this.repo.delete(season.id);
    }

    /** Manual seasons of a training, oldest start first. */
    findByTraining(trainingId: string): Promise<TrainingManualSeason[]> {
        return this.repo.find({
            where: { training: { id: trainingId } },
            order: { startsOn: 'ASC' },
        });
    }
}
