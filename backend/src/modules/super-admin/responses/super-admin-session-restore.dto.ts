import { TrainingSessionStatus } from 'src/enum/training.enum';

/** Status a cancelled session got back: CLOSED, or OPEN when its last round was unfinished. */
export interface SuperAdminSessionRestoreDto {
    status: TrainingSessionStatus;
}
