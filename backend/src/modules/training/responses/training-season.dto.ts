import { TrainingSeason } from '../utils/season.utils';

export interface TrainingSeasonDto {
    /** Start date (`YYYY-MM-DD`) of an automatic season, uuid of a custom one. */
    id: string;
    name: string;
    /** Inclusive start date. */
    from: string;
    /** Exclusive end date. */
    to: string;
    /** True for a custom season, false for an automatic one. */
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
