import { TrainingBadgeKey } from 'src/enum/training.enum';

/** -1 below bronze, 0 bronze, 1 silver, 2 gold. */
export type TrainingBadgeTier = -1 | 0 | 1 | 2;

export interface TrainingBadgeDto {
    key: TrainingBadgeKey;
    tier: TrainingBadgeTier;
    /** Raw value the tier is computed from. */
    value: number;
    /** Next threshold to reach, null at gold. */
    next: number | null;
}
