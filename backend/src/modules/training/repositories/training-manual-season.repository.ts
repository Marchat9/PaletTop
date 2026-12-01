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

    /** Saves these seasons in one transaction, in order: all of them or none. */
    async saveAll(seasons: TrainingManualSeason[]): Promise<void> {
        await this.repo.manager.transaction(async (manager) => {
            for (const season of seasons) {
                await manager.save(TrainingManualSeason, season);
            }
        });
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
