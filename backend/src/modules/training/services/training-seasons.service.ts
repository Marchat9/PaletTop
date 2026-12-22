import {
    BadRequestException,
    ConflictException,
    Injectable,
    Logger,
    NotFoundException,
} from '@nestjs/common';
import { Training } from 'src/entities/training.entity';
import { TrainingManualSeason } from 'src/entities/training-manual-season.entity';
import { TrainingManualSeasonRepository } from '../repositories/training-manual-season.repository';
import { TrainingSessionRepository } from '../repositories/training-session.repository';
import { toTrainingSeasonDto, TrainingSeasonDto } from '../responses/training-season.dto';
import { todayInParis } from '../utils/paris-date.utils';
import { ALL_SEASONS_ID, findSeason, resolveSeasons, TrainingSeason } from '../utils/season.utils';
import { TrainingClubRankingCache } from './training-club-ranking-cache.service';
import { TrainingAuthService } from './training-auth.service';

export interface ResolvedSeason {
    /** Every season of the training, most recent first. */
    seasons: TrainingSeason[];
    /** The season asked for; null for every session (`all`). */
    season: TrainingSeason | null;
}

export interface AdminResolvedSeason extends ResolvedSeason {
    training: Training;
}

/** A custom season as the admin writes it (`YYYY-MM-DD` dates, the end included). */
export interface SeasonInput {
    name: string;
    startsOn: string;
    endsOn: string;
}

const DATE_ID = /^\d{4}-\d{2}-\d{2}$/;
const END_BEFORE_START = 'La fin de la saison ne peut pas précéder son début.';
const UNKNOWN_SEASON = 'Saison introuvable.';

@Injectable()
export class TrainingSeasonsService {
    private readonly logger = new Logger(TrainingSeasonsService.name);

    constructor(
        private readonly trainingAuthService: TrainingAuthService,
        private readonly manualSeasonRepo: TrainingManualSeasonRepository,
        private readonly trainingSessionRepo: TrainingSessionRepository,
        private readonly clubRankingCache: TrainingClubRankingCache,
    ) {}

    /**
     * Seasons of a training and the one asked for, none for `all`. When `seasonId` is absent: the
     * automatic season containing `defaultDay` (today when absent). An id that is a date and
     * matches no season is an old identifier (custom seasons used to be identified by their start):
     * it finds the custom season starting that day, else the default season. Any other unknown id
     * is refused.
     *
     * @param defaultDay Paris day (`YYYY-MM-DD`) whose season is the default
     */
    async resolve(
        training: Training,
        seasonId?: string,
        defaultDay?: string,
    ): Promise<ResolvedSeason> {
        const seasons = await this.seasonsOf(training, await this.manualSeasonsOf(training));
        if (seasonId === ALL_SEASONS_ID) {
            return { seasons, season: null };
        }
        const defaultSeason = findSeason(seasons, defaultDay ?? todayInParis());
        if (seasonId === undefined) {
            return { seasons, season: defaultSeason };
        }
        const season = seasons.find((candidate) => candidate.id === seasonId);
        if (season) {
            return { seasons, season };
        }
        if (DATE_ID.test(seasonId)) {
            const legacy = seasons.find(
                (candidate) => candidate.manual && candidate.from === seasonId,
            );
            return { seasons, season: legacy ?? defaultSeason };
        }
        this.logger.warn({
            event: 'season.refused',
            message: 'Season lookup refused: unknown season',
            reason: 'unknown_season',
            seasonId,
        });
        throw new BadRequestException(UNKNOWN_SEASON);
    }

    /** Same as `resolve`, once the admin password has been checked. */
    async resolveForAdmin(
        code: string,
        password: string,
        seasonId?: string,
    ): Promise<AdminResolvedSeason> {
        const training = await this.trainingAuthService.findWithAdminAuth(code, password);
        return { training, ...(await this.resolve(training, seasonId)) };
    }

    /** Creates a custom season; it may overlap any other season. Returns every season. */
    async createSeason(
        code: string,
        password: string,
        input: SeasonInput,
    ): Promise<TrainingSeasonDto[]> {
        const training = await this.trainingAuthService.findWithAdminAuth(code, password);
        this.assertPeriod(input);
        await this.assertNameFree(training, input.name);
        const season = this.manualSeasonRepo.create({ training, ...input });
        await this.manualSeasonRepo.save(season);
        this.clubRankingCache.invalidate(training.id);
        this.logger.log({
            event: 'season.created',
            message: 'Custom season created',
            seasonId: season.id,
            startsOn: input.startsOn,
            endsOn: input.endsOn,
        });
        return this.seasonDtosOf(training);
    }

    /** Changes the name and the dates of a custom season. Returns every season. */
    async updateSeason(
        code: string,
        password: string,
        seasonId: string,
        input: SeasonInput,
    ): Promise<TrainingSeasonDto[]> {
        const training = await this.trainingAuthService.findWithAdminAuth(code, password);
        const season = await this.findCustomSeason(training, seasonId);
        this.assertPeriod(input);
        await this.assertNameFree(training, input.name, seasonId);
        Object.assign(season, input);
        await this.manualSeasonRepo.save(season);
        this.clubRankingCache.invalidate(training.id);
        this.logger.log({
            event: 'season.updated',
            message: 'Custom season updated',
            seasonId,
            startsOn: input.startsOn,
            endsOn: input.endsOn,
        });
        return this.seasonDtosOf(training);
    }

    /** Deletes a custom season (sessions and matches are not touched). Returns every season. */
    async deleteSeason(
        code: string,
        password: string,
        seasonId: string,
    ): Promise<TrainingSeasonDto[]> {
        const training = await this.trainingAuthService.findWithAdminAuth(code, password);
        const season = await this.findCustomSeason(training, seasonId);
        await this.manualSeasonRepo.remove(season);
        this.clubRankingCache.invalidate(training.id);
        this.logger.log({
            event: 'season.deleted',
            message: 'Custom season deleted',
            seasonId,
        });
        return this.seasonDtosOf(training);
    }

    private async assertNameFree(training: Training, name: string, ownId?: string): Promise<void> {
        const normalize = (value: string) => value.trim().toLocaleLowerCase('fr');
        const seasons = await this.manualSeasonsOf(training);
        const taken = seasons.some(
            (season) => season.id !== ownId && normalize(season.name) === normalize(name),
        );
        if (taken) {
            this.logger.warn({
                event: 'season.refused',
                message: 'Season refused: name already used',
                reason: 'name_taken',
            });
            throw new ConflictException('Une saison porte déjà ce nom.');
        }
    }

    private assertPeriod(input: SeasonInput): void {
        if (input.endsOn < input.startsOn) {
            this.logger.warn({
                event: 'season.refused',
                message: 'Season refused: end before start',
                reason: 'end_before_start',
                startsOn: input.startsOn,
                endsOn: input.endsOn,
            });
            throw new BadRequestException(END_BEFORE_START);
        }
    }

    private async findCustomSeason(
        training: Training,
        seasonId: string,
    ): Promise<TrainingManualSeason> {
        const season = await this.manualSeasonRepo.findById(seasonId, training.id);
        if (!season) {
            this.logger.warn({
                event: 'season.refused',
                message: 'Season refused: not found in this training',
                reason: 'season_not_found',
                seasonId,
            });
            throw new NotFoundException(UNKNOWN_SEASON);
        }
        return season;
    }

    private manualSeasonsOf(training: Training): Promise<TrainingManualSeason[]> {
        return this.manualSeasonRepo.findByTraining(training.id);
    }

    private async seasonsOf(
        training: Training,
        manualSeasons: TrainingManualSeason[],
    ): Promise<TrainingSeason[]> {
        const firstSessionDay = await this.trainingSessionRepo.findFirstDayByTraining(training.id);
        return resolveSeasons(firstSessionDay, manualSeasons, todayInParis());
    }

    private async seasonDtosOf(training: Training): Promise<TrainingSeasonDto[]> {
        const seasons = await this.seasonsOf(training, await this.manualSeasonsOf(training));
        return seasons.map(toTrainingSeasonDto);
    }
}
