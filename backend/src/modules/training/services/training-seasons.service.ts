import { BadRequestException, ConflictException, Injectable, Logger } from '@nestjs/common';
import { Training } from 'src/entities/training.entity';
import { TrainingManualSeason } from 'src/entities/training-manual-season.entity';
import { TrainingManualSeasonRepository } from '../repositories/training-manual-season.repository';
import { TrainingSessionRepository } from '../repositories/training-session.repository';
import { toTrainingSeasonDto, TrainingSeasonDto } from '../responses/training-season.dto';
import { frenchDay, oneYearBefore, todayInParis } from '../utils/paris-date.utils';
import {
    addDays,
    ALL_SEASONS_ID,
    findSeason,
    isAutomatic,
    numberedSeasonName,
    resolveSeasons,
    SEASON_NUMBER_SUFFIX,
    seasonNumber,
    TrainingSeason,
} from '../utils/season.utils';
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

export interface StartManualSeasonInput {
    startsOn: string;
    /** Inclusive end date, null when no end is planned. */
    endsOn: string | null;
    /** Null for the default name: the season it starts in, numbered. */
    name: string | null;
}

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
     * season containing `defaultDay` if given, the newest otherwise. An unknown id is refused.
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
        if (seasonId === undefined) {
            return {
                seasons,
                season: defaultDay === undefined ? seasons[0] : findSeason(seasons, defaultDay),
            };
        }
        const season = seasons.find((candidate) => candidate.id === seasonId);
        if (!season) {
            this.logger.warn(`Unknown season ${seasonId} for training ${training.code}`);
            throw new BadRequestException('Saison introuvable.');
        }
        return { seasons, season };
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

    /**
     * Starts a manual season. It may start in the past (one year back at most, not in the future),
     * but only after the latest manual one: the history is not rewritten. The manual season still
     * running at its start ends the day before.
     */
    async startManualSeason(
        code: string,
        password: string,
        input: StartManualSeasonInput,
    ): Promise<TrainingSeasonDto[]> {
        const training = await this.trainingAuthService.findWithAdminAuth(code, password);
        const today = todayInParis();
        if (input.startsOn > today) {
            this.logger.warn(
                `Manual season refused for training ${code}: start ${input.startsOn} is in the future`,
            );
            throw new BadRequestException('Une saison ne peut pas commencer dans le futur.');
        }
        const earliestStart = oneYearBefore(today);
        if (input.startsOn < earliestStart) {
            this.logger.warn(
                `Manual season refused for training ${code}: start ${input.startsOn} before ${earliestStart}, more than one year back`,
            );
            throw new BadRequestException(
                `Une saison ne peut pas commencer plus d'un an dans le passé : au plus tôt le ${frenchDay(earliestStart)}.`,
            );
        }
        if (input.endsOn !== null && input.endsOn < input.startsOn) {
            this.logger.warn(
                `Manual season refused for training ${code}: end ${input.endsOn} before start ${input.startsOn}`,
            );
            throw new BadRequestException('La fin de la saison ne peut pas précéder son début.');
        }

        const manualSeasons = await this.manualSeasonsOf(training);
        const latest = manualSeasons.at(-1);
        if (latest && input.startsOn <= latest.startsOn) {
            this.logger.warn(
                `Manual season refused for training ${code}: start ${input.startsOn} not after the latest manual start ${latest.startsOn}`,
            );
            throw new ConflictException(
                `Une nouvelle saison doit commencer après le ${frenchDay(latest.startsOn)}, début de la dernière saison manuelle.`,
            );
        }

        const name =
            input.name || this.defaultName(await this.seasonsOf(training, manualSeasons), input);
        // The cut and the new season are written together: a failed insert must not leave the
        // previous manual season ended with no successor.
        const changes: TrainingManualSeason[] = [];
        const cut = latest && (latest.endsOn === null || latest.endsOn >= input.startsOn);
        if (cut) {
            latest.endsOn = addDays(input.startsOn, -1);
            changes.push(latest);
        }
        changes.push(
            this.manualSeasonRepo.create({
                training,
                name,
                startsOn: input.startsOn,
                endsOn: input.endsOn,
            }),
        );
        await this.manualSeasonRepo.saveAll(changes);
        this.clubRankingCache.invalidate(training.id);
        if (cut) {
            this.logger.log(
                `Manual season ${latest.name} of training ${code} now ends on ${latest.endsOn}`,
            );
        }
        this.logger.log(`Manual season ${name} started on ${input.startsOn} for training ${code}`);
        return this.seasonDtosOf(training);
    }

    /**
     * Back to automatic seasons from today: the running manual season ends yesterday, or is
     * deleted when it only started today.
     */
    async resumeAutomatic(code: string, password: string): Promise<TrainingSeasonDto[]> {
        const training = await this.trainingAuthService.findWithAdminAuth(code, password);
        const manualSeasons = await this.manualSeasonsOf(training);
        const seasons = await this.seasonsOf(training, manualSeasons);
        const running = isAutomatic(seasons)
            ? undefined
            : manualSeasons.find((season) => season.startsOn === seasons[0].id);
        if (!running) {
            this.logger.warn(
                `Back to automatic seasons refused for training ${code}: already automatic`,
            );
            throw new BadRequestException('Les saisons sont déjà automatiques.');
        }

        // Whichever branch, the seasons change (invalidated even if the write fails: harmless).
        this.clubRankingCache.invalidate(training.id);
        const today = todayInParis();
        if (running.startsOn >= today) {
            await this.manualSeasonRepo.remove(running);
            this.logger.log(`Manual season ${running.name} of training ${code} deleted`);
        } else {
            running.endsOn = addDays(today, -1);
            await this.manualSeasonRepo.save(running);
            this.logger.log(
                `Manual season ${running.name} of training ${code} now ends on ${running.endsOn}`,
            );
        }
        this.logger.log(`Training ${code} back to automatic seasons`);
        return this.seasonDtosOf(training);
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

    /**
     * Name of the season the new one starts in, numbered after the seasons already named after it:
     * `Saison 2026-2027 (2)`, then `(3)`.
     */
    private defaultName(seasons: TrainingSeason[], input: StartManualSeasonInput): string {
        const base = findSeason(seasons, input.startsOn).name.replace(SEASON_NUMBER_SUFFIX, '');
        const numbers = seasons
            .map((season) => seasonNumber(season.name, base))
            .filter((number) => number !== null);
        return numberedSeasonName(base, Math.max(1, ...numbers) + 1);
    }
}
