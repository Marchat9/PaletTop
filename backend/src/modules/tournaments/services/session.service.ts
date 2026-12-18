import {
    BadRequestException,
    ConflictException,
    Injectable,
    Logger,
    NotFoundException,
} from '@nestjs/common';
import { CompetitionMode } from 'src/enum/tounament.enum';
import { Transactional } from 'typeorm-transactional';
import { AppSettingKey } from 'src/enum/app-setting.enum';
import { AppSettingsService } from 'src/modules/app-settings/app-settings.service';
import { MatchesSession } from 'src/entities/matches-session.entity';
import { TournamentMatch } from 'src/entities/tounament-match.entity';
import { Tournament } from 'src/entities/tournament.entity';
import { MatchesSessionStatus, MatchStatus, TournamentStatus } from 'src/enum/status.enum';
import { RealtimeGateway } from 'src/modules/realtime/realtime.gateway';
import { TournamentRepository } from 'src/modules/tournaments/repositories/tournament.repository';
import {
    AdminTournamentDto,
    toAdminTournamentDto,
    toTournamentMetaDto,
} from 'src/modules/tournaments/responses/admin-tournament.dto';
import { MatchHistoryDto } from 'src/modules/tournaments/responses/match-history.dto';
import { NotificationEventType } from 'src/modules/notifications/notification-event.types';
import { NotificationService } from 'src/modules/notifications/notification.service';
import { TournamentAuthService } from 'src/modules/tournaments/services/tournament-auth.service';
import { sanitizeTournament } from 'src/modules/tournaments/utils/tournament.utils';
import { SessionRepository } from '../repositories/session.repository';
import { toPlayerMatchDto } from '../responses/player-match.dto';
import { SessionResponseDto, toSessionResponseDto } from '../responses/session.response';
import { TournamentStatusInfo } from '../responses/tournament-status.dto';
import {
    GenerationOptions,
    StartChoice,
    StartOptions,
    TournamentStrategy,
} from '../strategies/tournament-strategy.abstract';
import { TournamentStrategyFactory } from '../strategies/tournament-strategy.factory';
import { TournamentPlanService } from './tournament-plan.service';
import { RankingService } from './ranking.service';
import {
    appendMatchesSessionToTournament,
    updateTournamentWithUpdatedSession,
} from 'src/modules/tournaments/strategies/tournament-strategy.utils';

/** The start request: the launch dialog's choice and the team count it was computed for. */
export interface StartRequest extends StartChoice {
    /** Mode the options were written for; a different one than the tournament's refuses the start. */
    competitionMode?: CompetitionMode;
    /** Team count of the launch check; a different count now means the check is outdated. */
    expectedTeamCount?: number;
}

/** What a refusal log may carry next to its reason. */
interface RefusalFields {
    status?: string;
    teams?: number;
    expectedTeams?: number;
    roundNumber?: number;
    lostMatches?: number;
}

@Injectable()
export class SessionService {
    private readonly logger = new Logger(SessionService.name);

    constructor(
        private readonly tournamentRepo: TournamentRepository,
        private readonly sessionRepo: SessionRepository,
        private readonly tournamentAuthService: TournamentAuthService,
        private readonly gateway: RealtimeGateway,
        private readonly rankingService: RankingService,
        private readonly strategyFactory: TournamentStrategyFactory,
        private readonly planService: TournamentPlanService,
        private readonly appSettingsService: AppSettingsService,
        private readonly notifications: NotificationService,
    ) {}

    /** Settings the strategies need to generate the matches of a session. */
    private async generationOptions(): Promise<GenerationOptions> {
        return {
            byeLoserCap: await this.appSettingsService.get(AppSettingKey.BYE_LOSER_SCORE_CAP),
        };
    }

    async startTournament(
        code: string,
        password: string,
        request: StartRequest = {},
    ): Promise<AdminTournamentDto> {
        const tournament = await this.tournamentAuthService.findWithAdminAuth({ code }, password, {
            withTeams: true,
        });
        const { competitionMode, expectedTeamCount, ...choice } = request;
        if (competitionMode && competitionMode !== tournament.configuration.competitionMode) {
            this.logRefusal('tournament.start_refused', 'competition_mode_changed');
            throw new BadRequestException(
                `Le tournoi n'est pas en mode ${competitionMode}, relancez la vérification.`,
            );
        }

        if (tournament.status !== TournamentStatus.DRAFT) {
            this.logRefusal('tournament.start_refused', 'not_draft', { status: tournament.status });
            throw new BadRequestException('Le tournoi doit être en mode brouillon pour démarrer.');
        }
        if (!tournament.teams.length) {
            this.logRefusal('tournament.start_refused', 'no_team');
            throw new BadRequestException('Aucune équipe inscrite au tournoi.');
        }
        // Checked before any write: the admin confirmed a plan computed for another team count.
        if (expectedTeamCount !== undefined && expectedTeamCount !== tournament.teams.length) {
            this.logRefusal('tournament.start_refused', 'team_count_changed', {
                teams: tournament.teams.length,
                expectedTeams: expectedTeamCount,
            });
            throw new ConflictException("Le nombre d'équipes a changé, relancez la vérification.");
        }

        const tournamentCode = tournament.code;
        const strategy = this.strategyFactory.create(tournament.configuration.competitionMode);
        const startOptions: StartOptions = {
            settings: await this.planService.getPlanSettings(),
            choice,
        };
        const { tournamentWithMatches, session } = await this.writeTournamentStart(
            tournament,
            strategy,
            startOptions,
        );

        // ==== Final common steps (after commit) ====
        const newSessionMatches = tournamentWithMatches.matchsSessions.find(
            (s) => s.sessionNumber === session.sessionNumber,
        )!;
        // Emit new session data
        this.gateway.emitSessionUpdated(
            tournamentCode,
            this.toSessionDto(strategy, tournament, newSessionMatches),
        );
        // Emit match for every team in new session
        this.emitNewMatchForEachTeam(tournamentCode, newSessionMatches);

        // Emit first ranking - everyone with 0 point.
        this.rankingService.scheduleRankingUpdate(tournamentCode);

        // Build then return and emit tournament status info.
        const statusAfterStart = await this.buildTournamentStatus(strategy, tournamentWithMatches);
        // The general room is public (spectators): no team codes in what is broadcast there.
        this.gateway.emitTournamentUpdated(
            tournamentCode,
            toTournamentMetaDto(tournamentWithMatches, statusAfterStart),
        );
        // ====================

        this.notifications.publish({
            type: NotificationEventType.TOURNAMENT_STARTED,
            name: tournament.name,
            competitionMode: tournament.configuration.competitionMode,
            teamCount: tournament.teams.length,
        });

        return toAdminTournamentDto(
            tournamentWithMatches,
            statusAfterStart,
            await this.planService.buildPlan(tournamentWithMatches, strategy),
        );
    }

    /**
     * Every write of a start, in one transaction: if a strategy step fails, the tournament stays
     * in DRAFT with nothing created, and can be fixed then started again.
     */
    @Transactional()
    private async writeTournamentStart(
        tournament: Tournament,
        strategy: TournamentStrategy,
        startOptions: StartOptions,
    ): Promise<{ tournamentWithMatches: Tournament; session: MatchesSession }> {
        // ====== Common ======
        // Common step: Create initial session
        const session = await this.sessionRepo.save(
            this.sessionRepo.create({
                tournament: { id: tournament.id } as Tournament,
                sessionNumber: 1,
                openedAt: new Date(),
            }),
        );
        // Common step: Update Tournament status
        const tournamentActive = await this.tournamentRepo.updateStatus(
            tournament,
            TournamentStatus.ACTIVE,
        );
        // ====================

        // ========== Strategy ==========
        // Strategy step: Prepare Tournament to start
        const tournamentPrepared = await strategy.prepareTournamentStart(
            tournamentActive,
            startOptions,
        );

        // Strategy step: Assign saved pools in current tournament object
        const tournamentWithPool = {
            ...tournamentPrepared,
            pools: await strategy.assignTeamsToFirstPools(tournamentPrepared),
        };

        // Strategy step: Generate matches in session first
        const tournamentWithMatches = appendMatchesSessionToTournament(
            tournamentWithPool,
            session,
            await strategy.generateSessionMatches(
                tournamentWithPool,
                session,
                await this.generationOptions(),
            ),
        );
        // ==============================
        this.logger.log(`Tournament ${tournament.code} started with session '1' created`);

        return { tournamentWithMatches, session };
    }

    async nextSession(code: string, password: string): Promise<AdminTournamentDto> {
        const tournament = await this.tournamentAuthService.findWithAdminAuth({ code }, password, {
            withTeams: true,
            withMatches: true,
            withSessions: true,
            withPools: true,
        });

        if (tournament.status !== TournamentStatus.ACTIVE) {
            this.logRefusal('round.generate_refused', 'tournament_not_active', {
                status: tournament.status,
            });
            throw new BadRequestException(
                `Impossible de générer le prochain round pour un tournoi en statut "${tournament.status}".`,
            );
        }

        // ==== Common data ====
        const tournamentCode = tournament.code;
        const strategy = this.strategyFactory.create(tournament.configuration.competitionMode);
        const currentSession = tournament.matchsSessions.sort(
            (a, b) => b.sessionNumber - a.sessionNumber,
        )[0];
        // ====================

        // Strategy step: Check if next session could be started.
        if (!currentSession || !strategy.canStartNextSession(currentSession)) {
            this.logRefusal('round.generate_refused', 'round_not_finished');
            throw new BadRequestException(
                'Tous les matchs du round en cours doivent être validés avant de lancer le suivant.',
            );
        }
        // Phase limits (rounds count, final reached) were only enforced by the UI buttons.
        const statusBeforeNext = await this.computePhaseStatus(strategy, tournament);
        if (!statusBeforeNext.canGenerateNewSession) {
            this.logRefusal('round.generate_refused', 'no_round_left');
            throw new BadRequestException(
                "Aucun round supplémentaire n'est prévu : le tournoi peut être clôturé.",
            );
        }

        const { currentSessionClosed, newSession, tournamentWithMatches } =
            await this.writeNextSession(tournament, currentSession, strategy);

        // ======= Common steps (after commit) =======
        // Common step: emit session update
        this.gateway.emitSessionUpdated(
            tournamentCode,
            this.toSessionDto(strategy, tournament, currentSessionClosed),
        );
        // Common step: emit history update for just closed session
        await this.emitHistoryForSession(tournamentCode, currentSessionClosed);

        // data
        const newSessionMatches = tournamentWithMatches.matchsSessions.find(
            (s) => s.sessionNumber === newSession.sessionNumber,
        )!;
        // Common step: Emit new session data
        this.gateway.emitSessionUpdated(
            tournamentCode,
            this.toSessionDto(strategy, tournament, newSessionMatches),
        );
        // Common step: Emit match for every team in new session
        this.emitNewMatchForEachTeam(tournamentCode, newSessionMatches);
        // A bye of the new session is validated straight away: its win changes the ranking.
        this.rankingService.scheduleRankingUpdate(tournamentCode);

        // Common step: Emit new tournament information
        const tournamentStatusInfoForNextSession = await this.buildTournamentStatus(
            strategy,
            tournamentWithMatches,
        );
        this.gateway.emitTournamentUpdated(
            tournamentCode,
            toTournamentMetaDto(tournamentWithMatches, tournamentStatusInfoForNextSession),
        );

        return toAdminTournamentDto(
            sanitizeTournament(tournament),
            tournamentStatusInfoForNextSession,
            await this.planService.buildPlan(tournament, strategy),
        );
    }

    /** Closing the current session and opening the next one succeed or fail together. */
    @Transactional()
    private async writeNextSession(
        tournament: Tournament,
        currentSession: MatchesSession,
        strategy: TournamentStrategy,
    ): Promise<{
        currentSessionClosed: MatchesSession;
        newSession: MatchesSession;
        tournamentWithMatches: Tournament;
    }> {
        // Common step: Close current session
        const currentSessionClosed = await this.sessionRepo.updateStatus(
            currentSession,
            MatchesSessionStatus.CLOSED,
        );
        const tournamentWithSessionUpdated = updateTournamentWithUpdatedSession(
            tournament,
            currentSessionClosed,
        );

        // Common step: Generate new next session
        const newSession = await this.sessionRepo.save(
            this.sessionRepo.create({
                tournament: { id: tournament.id } as Tournament,
                sessionNumber: currentSession.sessionNumber + 1,
                openedAt: new Date(),
            }),
        );

        // Strategy step: Generate new session with match associated
        const tournamentWithMatches = appendMatchesSessionToTournament(
            tournamentWithSessionUpdated,
            newSession,
            await strategy.generateSessionMatches(
                tournamentWithSessionUpdated,
                newSession,
                await this.generationOptions(),
            ),
        );

        return { currentSessionClosed, newSession, tournamentWithMatches };
    }

    /**
     * Deletes the latest round, matches and scores included, and reopens the one before it. The
     * admin then corrects a score of that round through the usual way, and draws the next round
     * again. Only the latest round can go: replaying several would cost the players their time.
     */
    async cancelLastSession(
        code: string,
        password: string,
        confirmLoseScores: boolean,
    ): Promise<AdminTournamentDto> {
        const tournament = await this.tournamentAuthService.findWithAdminAuth({ code }, password, {
            withTeams: true,
            withMatches: true,
            withSessions: true,
        });
        if (tournament.status !== TournamentStatus.ACTIVE) {
            this.logRefusal('round.cancel_refused', 'tournament_not_active', {
                status: tournament.status,
            });
            throw new BadRequestException(
                `Impossible d'annuler un round pour un tournoi en statut "${tournament.status}".`,
            );
        }

        const sessions = [...tournament.matchsSessions].sort(
            (a, b) => a.sessionNumber - b.sessionNumber,
        );
        const lastSession = sessions[sessions.length - 1];
        const previousSession = sessions[sessions.length - 2];
        if (!lastSession || !previousSession) {
            this.logRefusal('round.cancel_refused', 'first_round');
            throw new BadRequestException(
                "Le premier round ne peut pas être annulé : il n'y a aucun round avant lui.",
            );
        }

        const beganCount = lastSession.matches.filter(
            (match) => !match.isBye && match.status !== MatchStatus.PENDING,
        ).length;
        if (beganCount > 0 && !confirmLoseScores) {
            this.logRefusal('round.cancel_refused', 'scores_not_confirmed', {
                roundNumber: lastSession.sessionNumber,
                lostMatches: beganCount,
            });
            throw new BadRequestException(
                `${beganCount} match(s) du round ${lastSession.sessionNumber} ont commencé : leurs scores seraient perdus. Confirmez pour annuler quand même.`,
            );
        }

        const reopened = await this.writeSessionCancellation(lastSession, previousSession);
        // Who, from where and in which tournament: the request context adds ip, role and code.
        this.logger.log({
            event: 'round.cancelled',
            message: 'Tournament round cancelled',
            roundNumber: lastSession.sessionNumber,
            lostMatches: beganCount,
            reopenedRound: reopened.sessionNumber,
        });

        // ======= Common steps (after commit) =======
        const strategy = this.strategyFactory.create(tournament.configuration.competitionMode);
        const refreshed = await this.tournamentAuthService.findWithAdminAuth({ code }, password, {
            withTeams: true,
            withMatches: true,
            withSessions: true,
            withPools: true,
        });
        const previousWithMatches =
            refreshed.matchsSessions.find((s) => s.id === reopened.id) ?? reopened;

        this.gateway.emitSessionCancelled(refreshed.code, {
            sessionNumber: lastSession.sessionNumber,
            previousSession: this.toSessionDto(strategy, refreshed, previousWithMatches),
        });
        // Teams of the deleted round are back to their previous match, history included.
        await this.emitHistoryForSession(refreshed.code, lastSession);
        this.rankingService.scheduleRankingUpdate(refreshed.code);

        const statusAfterCancel = await this.buildTournamentStatus(strategy, refreshed);
        this.gateway.emitTournamentUpdated(
            refreshed.code,
            toTournamentMetaDto(refreshed, statusAfterCancel),
        );

        return toAdminTournamentDto(
            sanitizeTournament(refreshed),
            statusAfterCancel,
            await this.planService.buildPlan(refreshed, strategy),
        );
    }

    /** Deleting the latest round and reopening the one before succeed or fail together. */
    @Transactional()
    private async writeSessionCancellation(
        lastSession: MatchesSession,
        previousSession: MatchesSession,
    ): Promise<MatchesSession> {
        await this.sessionRepo.deleteWithMatches(lastSession.id);
        return this.sessionRepo.reopen(previousSession);
    }

    async completeTournament(code: string, password: string): Promise<AdminTournamentDto> {
        const tournament = await this.tournamentAuthService.findWithAdminAuth({ code }, password, {
            withTeams: true,
            withSessions: true,
        });

        // ==== Common data ====
        const tournamentCode = tournament.code;
        const strategy = this.strategyFactory.create(tournament.configuration.competitionMode);
        const openSession = tournament.matchsSessions.find(
            (s) => s.status === MatchesSessionStatus.OPEN,
        );
        // ====================

        // Strategy step: Check if tournament could be completed.
        if (!openSession || !strategy.canCompleteTournament(tournament)) {
            this.logRefusal('tournament.complete_refused', 'not_in_progress', {
                status: tournament.status,
            });
            throw new BadRequestException(
                `Le tournoi et un round doivent être en cours pour clôturer le tournoi. Statut actuel : "${tournament.status}".`,
            );
        }
        const statusBeforeCompletion = await this.computePhaseStatus(strategy, tournament);
        if (!statusBeforeCompletion.canFinishTournament) {
            this.logRefusal('tournament.complete_refused', 'phases_not_played');
            throw new BadRequestException(
                "Le tournoi ne peut pas encore être clôturé : toutes ses phases n'ont pas été jouées.",
            );
        }
        this.logger.log(
            `Tournament ${tournamentCode} completing — transitioning ACTIVE → COMPLETED`,
        );

        const { closedSession, completedTournament } = await this.writeTournamentCompletion(
            tournament,
            openSession,
        );

        // ==== Common steps (after commit) ====
        // Common step: emit updated session data
        this.gateway.emitSessionUpdated(
            tournamentCode,
            this.toSessionDto(strategy, tournament, closedSession),
        );
        // Common step: emit history update for just closed session
        await this.emitHistoryForSession(tournamentCode, closedSession);

        // Common step: Emit new tournament information
        const statusAfterComplete = await this.buildTournamentStatus(strategy, completedTournament);
        this.gateway.emitTournamentUpdated(
            tournamentCode,
            toTournamentMetaDto(completedTournament, statusAfterComplete),
        );

        this.notifications.publish({
            type: NotificationEventType.TOURNAMENT_COMPLETED,
            name: tournament.name,
            competitionMode: tournament.configuration.competitionMode,
            teamCount: tournament.teams.length,
            activatedAt: completedTournament.activatedAt ?? null,
            completedAt: completedTournament.completedAt ?? null,
            rounds: tournament.matchsSessions
                .map((session) => (session.id === closedSession.id ? closedSession : session))
                .sort((a, b) => a.sessionNumber - b.sessionNumber)
                .map((session) => ({
                    number: session.sessionNumber,
                    openedAt: session.openedAt ?? null,
                    closedAt: session.closedAt ?? null,
                })),
        });

        return toAdminTournamentDto(
            completedTournament,
            statusAfterComplete,
            await this.planService.buildPlan(completedTournament, strategy),
        );
    }

    /** Closing the last session and completing the tournament succeed or fail together. */
    @Transactional()
    private async writeTournamentCompletion(
        tournament: Tournament,
        openSession: MatchesSession,
    ): Promise<{ closedSession: MatchesSession; completedTournament: Tournament }> {
        // Common step: Close last session
        const closedSession = await this.sessionRepo.updateStatus(
            openSession,
            MatchesSessionStatus.CLOSED,
        );
        const tournamentWithSessionUpdated = updateTournamentWithUpdatedSession(
            tournament,
            closedSession,
        );

        // Common step: Complete tournament
        const completedTournament = await this.tournamentRepo.updateStatus(
            tournamentWithSessionUpdated,
            TournamentStatus.COMPLETED,
        );

        return { closedSession, completedTournament };
    }

    /** A business refusal, written before the exception: the request context adds who and where. */
    private logRefusal(event: string, reason: string, fields: RefusalFields = {}): void {
        this.logger.warn({ event, message: `${event}: ${reason}`, reason, ...fields });
    }

    async getSessions(tournamentCode: string): Promise<SessionResponseDto[]> {
        const tournament = await this.tournamentRepo.findByCode(tournamentCode);
        if (!tournament) throw new NotFoundException('Tournoi introuvable');
        const sessions = await this.sessionRepo.findAllByTournament(tournament.id);
        const strategy = this.strategyFactory.create(tournament.configuration.competitionMode);
        return sessions.map((session) => this.toSessionDto(strategy, tournament, session));
    }

    /** Session as sent to the clients, flagged when its scores stay correctable once closed. */
    private toSessionDto(
        strategy: TournamentStrategy,
        tournament: Tournament,
        session: MatchesSession,
    ): SessionResponseDto {
        return toSessionResponseDto(
            session,
            strategy.isDrawnSession(tournament, session.sessionNumber),
        );
    }

    /** Status from the persisted sessions, with their matches: what the admin buttons rely on. */
    private async computePhaseStatus(
        strategy: TournamentStrategy,
        tournament: Tournament,
    ): Promise<TournamentStatusInfo> {
        const sessions = await this.sessionRepo.findAllByTournament(tournament.id);
        return strategy.computeTournamentStatus(tournament, sessions);
    }

    public async buildTournamentStatus(
        strategy: TournamentStrategy | null,
        tournament: Tournament,
    ): Promise<TournamentStatusInfo | null> {
        try {
            const strat: TournamentStrategy =
                strategy || this.strategyFactory.create(tournament.configuration.competitionMode);
            const sessions =
                tournament.matchsSessions ||
                (await this.sessionRepo.findAllByTournament(tournament.id));
            return strat.computeTournamentStatus(tournament, sessions);
        } catch (e) {
            this.logger.error(`Tournament status failed`, e);
            return null;
        }
    }

    private async emitHistoryForSession(
        tournamentCode: string,
        session: MatchesSession,
    ): Promise<void> {
        const teamCodes = new Set<string>();
        for (const match of session.matches) {
            if (match.teamA?.code) teamCodes.add(match.teamA.code);
            if (match.teamB?.code) teamCodes.add(match.teamB.code);
        }
        if (teamCodes.size === 0) return;

        // One bulk lookup instead of one getTeamHistory() DB round trip per team — this
        // used to re-fetch the whole tournament + closed matches once per team involved in
        // the session (up to the full team count every round).
        const historyByTeamCode = await this.rankingService.getAllTeamsHistory(tournamentCode);
        for (const teamCode of teamCodes) {
            const history = (historyByTeamCode.get(teamCode) ?? []) as MatchHistoryDto[];
            this.gateway.emitHistoryUpdated(tournamentCode, teamCode, history);
        }
    }

    private emitNewMatchForEachTeam(code: string, session: MatchesSession) {
        for (const match of session.matches) {
            this.gateway.emitMatchUpdated(
                code,
                match.teamA.code,
                match.teamB?.code ?? null,
                toPlayerMatchDto({
                    ...match,
                    session: {
                        id: session.id,
                        sessionNumber: session.sessionNumber,
                        status: session.status,
                    },
                } as TournamentMatch),
            );
        }
    }
}
