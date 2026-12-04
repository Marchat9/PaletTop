import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Tournament } from 'src/entities/tournament.entity';
import { TournamentStatus } from 'src/enum/status.enum';
import { TournamentRepository } from 'src/modules/tournaments/repositories/tournament.repository';
import { toAdminTournamentDto } from 'src/modules/tournaments/responses/admin-tournament.dto';
import { GlobalRankingEntry } from 'src/modules/tournaments/responses/ranking.dto';
import { SessionResponseDto } from 'src/modules/tournaments/responses/session.response';
import { RankingService } from 'src/modules/tournaments/services/ranking.service';
import { SessionService } from 'src/modules/tournaments/services/session.service';
import { TournamentPlanService } from 'src/modules/tournaments/services/tournament-plan.service';
import {
    SuperAdminTournamentConfigurationDto,
    SuperAdminTournamentOverviewDto,
    SuperAdminTournamentRankingDto,
    SuperAdminTournamentTeamRowDto,
} from './responses/super-admin-tournament-detail.dto';
import { buildTeamRows, computeTournamentProgress } from './super-admin-tournament-detail.utils';
import { TOURNAMENT_NOT_FOUND } from './super-admin-id.pipe';

const TOP_RANKING_SIZE = 5;

function toIsoOrNull(date: Date | null | undefined): string | null {
    return date ? date.toISOString() : null;
}

/**
 * Read-only data of the super-admin tournament page, one method per tab. Each resolves the
 * tournament by id, then reuses the public services with its code: no ranking logic here.
 */
@Injectable()
export class SuperAdminTournamentDetailService {
    private readonly logger = new Logger(SuperAdminTournamentDetailService.name);

    constructor(
        private readonly tournamentRepo: TournamentRepository,
        private readonly sessionService: SessionService,
        private readonly rankingService: RankingService,
        private readonly planService: TournamentPlanService,
    ) {}

    async getOverview(id: string): Promise<SuperAdminTournamentOverviewDto> {
        const tournament = await this.findTournament(id);
        const [rounds, ranking, lastScoreAt] = await Promise.all([
            this.sessionService.getSessions(tournament.code),
            this.loadRanking(tournament),
            this.tournamentRepo.findLastScoreAt(tournament.id),
        ]);
        return {
            ...toAdminTournamentDto(tournament),
            activatedAt: toIsoOrNull(tournament.activatedAt),
            completedAt: toIsoOrNull(tournament.completedAt),
            lastScoreAt: toIsoOrNull(lastScoreAt),
            progress: computeTournamentProgress(rounds),
            topRanking: ranking.slice(0, TOP_RANKING_SIZE),
        };
    }

    async getTeams(id: string): Promise<SuperAdminTournamentTeamRowDto[]> {
        const tournament = await this.findTournament(id);
        const ranking = await this.loadRanking(tournament);
        return buildTeamRows(tournament.teams ?? [], ranking);
    }

    async getRounds(id: string): Promise<SessionResponseDto[]> {
        const tournament = await this.findTournament(id);
        return this.sessionService.getSessions(tournament.code);
    }

    async getRanking(id: string): Promise<SuperAdminTournamentRankingDto> {
        const tournament = await this.findTournament(id);
        const [ranking, plan] = await Promise.all([
            this.loadRanking(tournament),
            this.planService.buildPlan(tournament),
        ]);
        return { ranking, plan };
    }

    async getConfiguration(id: string): Promise<SuperAdminTournamentConfigurationDto> {
        const tournament = await this.findTournament(id);
        const plan = await this.planService.buildPlan(tournament);
        return {
            competitionMode: tournament.configuration.competitionMode,
            configuration: tournament.configuration,
            competitionConfiguration: tournament.configuration.competitionConfiguration,
            plan,
            createdAt: tournament.createdAt.toISOString(),
            activatedAt: toIsoOrNull(tournament.activatedAt),
            completedAt: toIsoOrNull(tournament.completedAt),
        };
    }

    /** Teams, players and their clubs are joined: the team rows list the clubs. */
    private async findTournament(id: string): Promise<Tournament> {
        const tournament = await this.tournamentRepo.findForAdmin({ id }, { withTeams: true });
        if (!tournament) {
            this.logger.warn(`Super-admin detail requested for unknown tournament ${id}`);
            throw new NotFoundException(TOURNAMENT_NOT_FOUND);
        }
        return tournament;
    }

    /** Nothing is ranked before the launch: the standings are only computed once started. */
    private loadRanking(tournament: Tournament): Promise<GlobalRankingEntry[]> {
        if (tournament.status === TournamentStatus.DRAFT) {
            return Promise.resolve([]);
        }
        return this.rankingService.getGlobalRanking(tournament.code);
    }
}
