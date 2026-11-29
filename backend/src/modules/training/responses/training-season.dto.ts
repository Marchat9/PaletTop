import { TrainingSeason } from '../utils/season.utils';

export interface TrainingSeasonDto {
    /** ISO start date (`YYYY-MM-DD`). */
    id: string;
    name: string;
    /** Inclusive start date. */
    from: string;
    /** Exclusive end date, null while the season runs. */
    to: string | null;
    manual: boolean;
}

export function toTrainingSeasonDto(season: TrainingSeason): TrainingSeasonDto {
    return {
        id: season.id,
        name: season.name,
        from: season.from,
        to: season.to,
        manual: season.manual,
    };
}
