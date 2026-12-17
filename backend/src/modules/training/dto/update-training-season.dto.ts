import { CreateTrainingSeasonDto } from './create-training-season.dto';

/** A season is edited as a whole: same name, start and end as when it is created. */
export class UpdateTrainingSeasonDto extends CreateTrainingSeasonDto {}
