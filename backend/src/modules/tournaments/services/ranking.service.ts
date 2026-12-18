import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RankingConfig } from 'src/config/ranking.config';
import { TournamentMatch } from 'src/entities/tounament-match.entity';
import { TournamentRepository } from 'src/modules/tournaments/repositories/tournament.repository';
import { RealtimeGateway } from 'src/modules/realtime/realtime.gateway';
import { MatchHistoryDto } from '../responses/match-history.dto';
import { toPlayerMatchDto, PlayerMatchDto } from '../responses/player-match.dto';
import { toTeamDto } from '../responses/admin-tournament.dto';
import { PlayerTeamDto, toPlayerTeamDto } from '../responses/player-team.dto';
import { GlobalRankingEntry } from '../responses/ranking.dto';
import { SessionRepository } from '../repositories/session.repository';
import { TournamentStrategyFactory } from '../strategies/tournament-strategy.factory';
import { setRequestRole } from 'src/modules/logging/request-context';

@Injectable()
export class RankingService {
    private readonly logger = new Logger(RankingService.name);
    private readonly rankingTimers = new Map<string, ReturnType<typeof setTimeout>>();
    /** When the broadcast now pending for each tournament was first requested. */
    private readonly pendingSince = new Map<string, number>();
    /** Recent scheduling times per tournament, to detect bursts. */
    private readonly recentSchedules = new Map<string, number[]>();
    private readonly config: RankingConfig;

    constructor(
        private readonly tournamentRepo: TournamentRepository,
        private readonly sessionRepo: SessionRepository,
        private readonly gateway: RealtimeGateway,
        private readonly strategyFactory: TournamentStrategyFactory,
        configService: ConfigService,
    ) {
        this.config = configService.getOrThrow<RankingConfig>('ranking');
    }

    /**
     * Recomputes and broadcasts the ranking once the validations settle. Each broadcast costs a
     * full ranking computation plus a message to every phone of the tournament, so the delay
     * adapts: short when validations are rare (the ranking follows quickly), longer during a
     * burst (many matches ending together), and capped so that a burst never freezes the ranking.
     */
    scheduleRankingUpdate(tournamentCode: string): void {
        const now = Date.now();
        const delay = this.isBurst(tournamentCode, now)
            ? this.config.burstDebounceMs
            : this.config.debounceMs;

        const existing = this.rankingTimers.get(tournamentCode);
        if (existing) clearTimeout(existing);
        const pendingSince = this.pendingSince.get(tournamentCode) ?? now;
        this.pendingSince.set(tournamentCode, pendingSince);
        const remainingWait = Math.max(0, pendingSince + this.config.maxWaitMs - now);
        const effectiveDelay = Math.min(delay, remainingWait);

        this.logger.debug(
            `Ranking update scheduled for tournament ${tournamentCode} in ${effectiveDelay}ms`,
        );
        const timer = setTimeout(async () => {
            this.rankingTimers.delete(tournamentCode);
            this.pendingSince.delete(tournamentCode);
            // Nobody awaits this callback: an uncaught rejection here (tournament deleted in the
            // meantime, database blip) would bring the whole process down.
            try {
                const ranking = await this.getGlobalRanking(tournamentCode);
                this.logger.log(
                    `Ranking emitted for tournament ${tournamentCode} (${ranking.length} teams)`,
                );
                this.gateway.emitRankingUpdated(tournamentCode, ranking);
            } catch (error) {
                this.logger.error(`Ranking update failed for tournament ${tournamentCode}`, error);
            }
        }, effectiveDelay);

        this.rankingTimers.set(tournamentCode, timer);
    }

    /** Records this call, and tells whether enough of them landed in the window to be a burst. */
    private isBurst(tournamentCode: string, now: number): boolean {
        const recent = (this.recentSchedules.get(tournamentCode) ?? []).filter(
            (at) => now - at < this.config.burstWindowMs,
        );
        recent.push(now);
        this.recentSchedules.set(tournamentCode, recent);
        return recent.length >= this.config.burstThreshold;
    }

    async getTeamCurrentMatch(
        tournamentCode: string,
        teamCode: string,
    ): Promise<PlayerMatchDto | null> {
        const tournament = await this.tournamentRepo.findWithRelations(
            { code: tournamentCode },
            { withTeams: true },
        );
        if (!tournament) throw new NotFoundException('Tournoi introuvable');

        const team = tournament.teams.find((t) => t.code === teamCode);
        if (!team) throw new NotFoundException('Équipe introuvable');
        setRequestRole('joueur', tournamentCode, team.number);

        const openSession = await this.sessionRepo.findOpenByTournament(tournament.id);
        if (!openSession) return null;

        const match = openSession.matches.find(
            (m) => m.teamA.id === team.id || m.teamB?.id === team.id,
        );
        if (!match) return null;

        match.session = openSession;
        return toPlayerMatchDto(match);
    }

    /** The team with its place in the tournament: stopped after the qualifiers or not. */
    async getPlayerTeam(tournamentCode: string, teamCode: string): Promise<PlayerTeamDto> {
        const tournament = await this.tournamentRepo.findWithRelations(
            { code: tournamentCode },
            { withTeams: true },
        );
        if (!tournament) throw new NotFoundException('Tournoi introuvable.');

        const team = tournament.teams.find((t) => t.code === teamCode);
        if (!team) throw new NotFoundException('Équipe introuvable.');
        setRequestRole('joueur', tournamentCode, team.number);

        const sessions = await this.sessionRepo.findAllByTournament(tournament.id);
        const strategy = this.strategyFactory.create(tournament.configuration.competitionMode);
        const status = strategy.computeTeamStatus(
            tournament,
            sessions.flatMap((s) => s.matches),
            team.id,
        );
        this.logger.log(`Team retrieved for tournament ${tournamentCode}`);
        return toPlayerTeamDto(toTeamDto(team), status);
    }

    async getTeamHistory(tournamentCode: string, teamCode: string): Promise<MatchHistoryDto[]> {
        const { histories, numbers } = await this.loadTeamHistories(tournamentCode);
        const history = histories.get(teamCode);
        if (history === undefined) throw new NotFoundException('Équipe introuvable');
        setRequestRole('joueur', tournamentCode, numbers.get(teamCode));
        return history;
    }

    // Computes every team's history from one DB round trip instead of one per team — used
    // whenever several teams' histories are needed together (e.g. after closing a session),
    // where calling getTeamHistory() in a loop would re-fetch the whole tournament and its
    // closed matches once per team.
    async getAllTeamsHistory(tournamentCode: string): Promise<Map<string, MatchHistoryDto[]>> {
        return (await this.loadTeamHistories(tournamentCode)).histories;
    }

    private async loadTeamHistories(tournamentCode: string): Promise<{
        histories: Map<string, MatchHistoryDto[]>;
        numbers: Map<string, number>;
    }> {
        const tournament = await this.tournamentRepo.findWithRelations(
            { code: tournamentCode },
            { withTeams: true },
        );
        if (!tournament) throw new NotFoundException('Tournoi introuvable');

        const closedSessions = await this.sessionRepo.findAllClosedByTournament(tournament.id);
        const allClosedMatches: TournamentMatch[] = closedSessions.flatMap((s) => s.matches);

        const strategy = this.strategyFactory.create(tournament.configuration.competitionMode);
        return {
            histories: new Map(
                tournament.teams.map((team) => [
                    team.code,
                    strategy.computeTeamHistory(allClosedMatches, team.id),
                ]),
            ),
            numbers: new Map(tournament.teams.map((team) => [team.code, team.number])),
        };
    }

    async getGlobalRanking(tournamentCode: string): Promise<GlobalRankingEntry[]> {
        const tournament = await this.tournamentRepo.findWithRelations(
            { code: tournamentCode },
            { withTeams: true },
        );
        if (!tournament) throw new NotFoundException('Tournoi introuvable');

        const sessions = await this.sessionRepo.findAllByTournament(tournament.id);
        const allMatches = sessions.flatMap((s) => s.matches);

        const strategy = this.strategyFactory.create(tournament.configuration.competitionMode);
        return strategy.computeStandings(tournament, allMatches);
    }
}
