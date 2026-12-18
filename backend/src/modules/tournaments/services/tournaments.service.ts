import { NotificationEventType } from 'src/modules/notifications/notification-event.types';
import { NotificationService } from 'src/modules/notifications/notification.service';
import { RealtimeGateway } from 'src/modules/realtime/realtime.gateway';
import {
    BadRequestException,
    ConflictException,
    Injectable,
    Logger,
    NotFoundException,
} from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import { Player } from 'src/entities/player.entity';
import { Team, TEAM_NAME_UNIQUE_INDEX } from 'src/entities/team.entity';
import { Tournament } from 'src/entities/tournament.entity';
import { TournamentStatus } from 'src/enum/status.enum';
import { AppSettingKey } from 'src/enum/app-setting.enum';
import { CompetitionMode, ScoreCalculation, TeamDisplay } from 'src/enum/tounament.enum';
import { AppSettingsService } from 'src/modules/app-settings/app-settings.service';
import { TournamentTeamDto } from 'src/modules/tournaments/dto/team-tournament.dto';
import {
    sortTeams,
    SpectatorTournamentDto,
    toSpectatorTournamentDto,
} from 'src/modules/tournaments/responses/spectator-tournament.dto';
import { SessionService } from 'src/modules/tournaments/services/session.service';
import { TournamentStrategyFactory } from 'src/modules/tournaments/strategies/tournament-strategy.factory';
import {
    extractCompetitionConfiguration,
    sanitizeTournament,
} from 'src/modules/tournaments/utils/tournament.utils';
import { generateNumericCode } from 'src/utils/numeric-code.util';
import { findTakenName } from '../utils/team-name.utils';
import { nextTeamNumber } from '../utils/team-number.utils';
import { AddMultipleTeamsToTournamentDto } from '../dto/add-team-to-tournament.dto';
import { CreateTournamentDto } from '../dto/create-tournament.dto';
import { UpdateTournamentConfigurationDto } from '../dto/update-tournament-configuration.dto';
import { MAX_TEAM_CAPACITY, TournamentConfigurationDto } from '../dto/tournament-configuration.dto';
import { StructuredTournamentConfig } from '../dto/tournament-comptetition-configuration.dto';
import { TournamentConfiguration } from 'src/entities/tournament-configuration.entity';
import { PlayerClubRepository } from '../repositories/player-club.repository';
import { LockedTournamentTeams, TeamRepository } from '../repositories/team.repository';
import { TournamentRepository } from '../repositories/tournament.repository';
import { TournamentAuthService } from './tournament-auth.service';
import { UpdateDisplayDto } from '../dto/update-display.dto';
import { toTournamentMetaDto } from '../responses/admin-tournament.dto';
import { TeamRostersDto, toTeamRosters } from '../responses/team-roster.dto';
import { TournamentStatusInfo } from '../responses/tournament-status.dto';
import { AdminPasswordService } from 'src/modules/admin-password/admin-password.service';
import { setRequestRole } from 'src/modules/logging/request-context';

@Injectable()
export class TournamentsService {
    private readonly logger = new Logger(TournamentsService.name);

    private readonly nbNumberInCode = 4;

    constructor(
        private readonly tournamentRepo: TournamentRepository,
        private readonly teamRepo: TeamRepository,
        private readonly playerClubRepo: PlayerClubRepository,
        private readonly tournamentAuthService: TournamentAuthService,
        private readonly sessionService: SessionService,
        private readonly strategyFactory: TournamentStrategyFactory,
        private readonly gateway: RealtimeGateway,
        private readonly appSettingsService: AppSettingsService,
        private readonly adminPassword: AdminPasswordService,
        private readonly notifications: NotificationService,
    ) {}

    private teamNameTaken(name: string): ConflictException {
        this.logger.warn(`Team name '${name}' refused: already used in the tournament`);
        return new ConflictException(`Le nom d'équipe « ${name} » existe déjà.`);
    }

    /**
     * Turns the refusal of the unique index, reached when two writes race for the same name,
     * into the conflict the admin gets otherwise. Any other error is rethrown as is.
     */
    private async refusingTakenNames<T>(write: () => Promise<T>): Promise<T> {
        try {
            return await write();
        } catch (error: unknown) {
            const driverError =
                error instanceof QueryFailedError
                    ? (error.driverError as { constraint?: string })
                    : undefined;
            if (driverError?.constraint === TEAM_NAME_UNIQUE_INDEX) {
                this.logger.warn('Team name refused by the database: already used');
                throw new ConflictException("Un nom d'équipe existe déjà.");
            }
            throw error;
        }
    }

    /**
     * The score calculation must be one of those offered for the competition mode (app setting
     * set by the super-admin). Not checked when an update keeps both unchanged, so a tournament
     * keeps a calculation that was offered when it was created.
     */
    private async assertScoreCalculationOffered(
        competitionMode: CompetitionMode,
        scoreCalculation: ScoreCalculation,
    ): Promise<void> {
        const offered = await this.appSettingsService.get(AppSettingKey.SCORE_CALCULATIONS_BY_MODE);
        if (!offered[competitionMode]?.includes(scoreCalculation)) {
            this.logger.warn(
                `Score calculation '${scoreCalculation}' refused for mode '${competitionMode}'`,
            );
            throw new BadRequestException(
                "Ce calcul des scores n'est pas disponible pour ce mode de compétition.",
            );
        }
    }

    /**
     * A structured tournament has at most as many consolations as the app setting allows (the
     * DTO only checks the lower bound: the upper one is a setting).
     */
    private async assertConsolationCountAllowed(config: TournamentConfigurationDto): Promise<void> {
        if (config.competitionMode !== CompetitionMode.STANDARD) return;
        const { consolationCount } = config.competitionConfiguration as StructuredTournamentConfig;
        const max = await this.appSettingsService.get(AppSettingKey.MAX_CONSOLATION_COUNT);
        if (consolationCount > max) {
            this.logger.warn(`Consolation count ${consolationCount} refused (max ${max})`);
            throw new BadRequestException(`Au maximum ${max} consolantes.`);
        }
    }

    /** The stored configuration built from a request, the same way at creation and on update. */
    private toTournamentConfiguration(config: TournamentConfigurationDto): TournamentConfiguration {
        return {
            maxTeamCapacity: config.maxTeamCapacity,
            scoreCalculation: config.scoreCalculation,
            pointsPerGame: config.pointsPerGame,
            rematch: !!config.rematch,
            matchAgainstFullSameClub: !!config.matchAgainstFullSameClub,
            matchAgainstPartialSameClub: !!config.matchAgainstPartialSameClub,
            teamDisplay: config.teamDisplay ?? TeamDisplay.NUMBER_PLAYERS,
            competitionMode: config.competitionMode,
            competitionConfiguration: extractCompetitionConfiguration(config),
        };
    }

    async findAll(): Promise<Tournament[]> {
        const tournaments = await this.tournamentRepo.findAll();
        return tournaments.map((t) => sanitizeTournament(t));
    }

    async findOne(id: string): Promise<Tournament> {
        const tournament = await this.tournamentRepo.findWithRelations(
            { id },
            { withTeams: true, withMatches: true },
        );
        if (!tournament) {
            this.logger.warn(`Tournament not found with id: ${id}`);
            throw new NotFoundException('Tournoi introuvable');
        }
        return sanitizeTournament(tournament);
    }

    async findSpectatorTournamentByCode(code: string): Promise<SpectatorTournamentDto> {
        // Teams: listed on the spectator screen until the first round starts.
        const tournament = await this.tournamentRepo.findWithRelations(
            { code },
            { withTeams: true },
        );
        if (!tournament) {
            this.logger.warn(`Tournament not found with code: ${code}`);
            throw new NotFoundException('Tournoi introuvable');
        }
        const strategy = this.strategyFactory.create(tournament.configuration.competitionMode);
        const status = await this.sessionService.buildTournamentStatus(strategy, tournament);
        return toSpectatorTournamentDto(tournament, status?.phaseName || '');
    }

    async findTeamRosters(code: string): Promise<TeamRostersDto> {
        const tournament = await this.tournamentRepo.findWithRelations(
            { code },
            { withTeams: true },
        );
        if (!tournament) {
            this.logger.warn(`Tournament not found with code: ${code}`);
            throw new NotFoundException('Tournoi introuvable');
        }
        return toTeamRosters(tournament);
    }

    /** Allowed at any status: it only changes what the screens show. */
    async updateDisplay(
        code: string,
        dto: UpdateDisplayDto,
    ): Promise<{ tournament: Tournament; status: TournamentStatusInfo | null }> {
        // Authenticated without the teams: saving them too would run their hooks again.
        const stored = await this.tournamentAuthService.findWithAdminAuth({ code }, dto.password);
        stored.configuration.teamDisplay = dto.teamDisplay;
        await this.tournamentRepo.save(stored);
        this.logger.log(`Tournament ${code} team display set to ${dto.teamDisplay}`);

        const tournament = await this.tournamentRepo.findWithRelations(
            { code },
            { withTeams: true, withMatches: true },
        );
        if (!tournament) {
            throw new NotFoundException('Tournoi introuvable');
        }
        const strategy = this.strategyFactory.create(tournament.configuration.competitionMode);
        const status = await this.sessionService.buildTournamentStatus(strategy, tournament);

        this.gateway.emitRostersUpdated(code, toTeamRosters(tournament));
        // With the status: without it the spectator screen would lose the phase name.
        this.gateway.emitTournamentUpdated(code, toTournamentMetaDto(tournament, status));
        return { tournament: sanitizeTournament(tournament), status };
    }

    /**
     * Sends the registered teams and their players to the tournament room after a team change. A
     * failure is only logged, the team change itself went through.
     */
    async broadcastTeamNames(tournamentCode: string): Promise<void> {
        try {
            const tournament = await this.tournamentRepo.findWithRelations(
                { code: tournamentCode },
                { withTeams: true },
            );
            if (!tournament) return;
            this.gateway.emitTeamsUpdated(tournamentCode, sortTeams(tournament.teams ?? []));
            this.gateway.emitRostersUpdated(tournamentCode, toTeamRosters(tournament));
        } catch (error) {
            this.logger.error(`Teams broadcast failed for tournament ${tournamentCode}`, error);
        }
    }

    /** `ip` is the caller's, only to tell the super-admin where a creation comes from. */
    async create(tournamentCreation: CreateTournamentDto, ip?: string): Promise<Tournament> {
        const config = tournamentCreation.configuration;
        await this.assertScoreCalculationOffered(config.competitionMode, config.scoreCalculation);
        await this.assertConsolationCountAllowed(config);

        const tournament = this.tournamentRepo.create({
            name: tournamentCreation.name,
            code: tournamentCreation.code,
            adminPassword: await this.adminPassword.hash(tournamentCreation.adminPassword),
            date: tournamentCreation.date,
            description: tournamentCreation.description,
            status: TournamentStatus.DRAFT,
            teams: [],
            matches: [],
            configuration: this.toTournamentConfiguration(config),
        });

        const saved = await this.tournamentRepo.save(tournament);
        this.logger.log(`Tournament created: ${saved.code}`);
        this.notifications.publish({
            type: NotificationEventType.TOURNAMENT_CREATED,
            ip,
            name: saved.name,
            competitionMode: saved.configuration.competitionMode,
            date: saved.date,
        });
        return sanitizeTournament(saved);
    }

    async authenticateAdmin(code: string, password: string): Promise<Tournament> {
        const tournament = await this.tournamentAuthService.findWithAdminAuth({ code }, password, {
            withTeams: true,
            withMatches: true,
        });
        return sanitizeTournament(tournament);
    }

    async findByTournamentCodeAndTeamCode(
        tournamentCode: string,
        teamCode: string,
    ): Promise<Tournament> {
        // Teams only. The player gets the rounds and the matches from their own endpoints (sessions,
        // team match, history): sending them here too made this response grow with every round,
        // each match being serialised three times (tournament, rounds, team).
        const tournament = await this.tournamentRepo.findWithRelations(
            { code: tournamentCode },
            { withTeams: true },
        );

        const playerTeam = tournament?.teams.find((team: Team) => team.code === teamCode);
        if (!tournament || !playerTeam) {
            this.logger.warn({ event: 'auth.failed', scope: 'team-code', code: tournamentCode });
            throw new NotFoundException('Tournoi ou équipe introuvable');
        }
        setRequestRole('joueur', tournamentCode, playerTeam.number);

        // The player's own team in full; the others reduced to what identifies them: neither their
        // code (the proof asked at validation) nor their players leave the server.
        const securedTeams = tournament.teams.map((team: Team) =>
            team.code === teamCode
                ? team
                : { id: team.id, name: team.name, number: team.number, players: [] },
        );

        tournament.teams = securedTeams as unknown as Team[];
        // Whatever the loading does, a player's response never carries the matches.
        Reflect.deleteProperty(tournament, 'matches');
        Reflect.deleteProperty(tournament, 'matchsSessions');
        return sanitizeTournament(tournament);
    }

    async addTeams(
        tournamentCode: string,
        dto: AddMultipleTeamsToTournamentDto,
    ): Promise<Tournament> {
        const tournament = await this.tournamentAuthService.findWithAdminAuth(
            { code: tournamentCode },
            dto.password,
            { withTeams: true, withMatches: true },
        );

        if (tournament.status !== TournamentStatus.DRAFT) {
            throw new BadRequestException(
                "Les équipes ne peuvent être ajoutées qu'en phase de configuration (statut Brouillon).",
            );
        }

        const strategy = this.strategyFactory.create(tournament.configuration.competitionMode);

        // Clubs
        const allClubNames: string[] = [
            ...new Set(
                dto.teams.flatMap((teamDto) =>
                    teamDto.players
                        .map((p) => p.club?.trim())
                        .filter((name): name is string => Boolean(name)),
                ),
            ),
        ];
        const resolvedClubs = await this.playerClubRepo.findOrCreateMany(allClubNames);

        // Everything that depends on the other teams (capacity, names, codes) is decided under
        // the lock, from the teams stored at that moment.
        const addUnderLock = async (locked: LockedTournamentTeams): Promise<void> => {
            // The capacity is also checked by the form, but the API must not rely on it. A soft
            // capacity (structured mode) is only a target: the absolute maximum applies instead.
            const capacity = strategy.isTeamCapacityHard()
                ? tournament.configuration.maxTeamCapacity
                : MAX_TEAM_CAPACITY;
            if (locked.teams.length + dto.teams.length > capacity) {
                throw new BadRequestException(
                    `Capacité maximale atteinte : ${capacity} équipes pour ce tournoi (${locked.teams.length} déjà inscrites).`,
                );
            }

            // A name made of spaces counts as no name.
            const typedNames = dto.teams.map((teamDto) => teamDto.name?.trim() || null);
            const usedNames = locked.teams.flatMap((team: Team) => team.name ?? []);
            const takenName = findTakenName(
                typedNames.flatMap((name) => name ?? []),
                usedNames,
            );
            if (takenName) {
                throw this.teamNameTaken(takenName);
            }

            const existingTeamCodes: string[] = locked.teams.map((team: Team) => team.code);
            let teamNumber = nextTeamNumber(locked.teams.map((team: Team) => team.number));

            const filledTeams: Team[] = dto.teams.map((teamDto, index) => {
                const code = generateNumericCode(existingTeamCodes, this.nbNumberInCode);

                const team = this.teamRepo.create({
                    name: typedNames[index],
                    number: teamNumber++,
                    club: teamDto.club || undefined,
                    code,
                    tournament,
                    players: teamDto.players.map((playerDto) => {
                        return Object.assign(new Player(), {
                            name: playerDto.name,
                            club: playerDto.club
                                ? resolvedClubs.get(playerDto.club.trim())
                                : undefined,
                            tournament,
                        });
                    }),
                });

                existingTeamCodes.push(code);
                return team;
            });

            await locked.save(filledTeams);
        };
        await this.refusingTakenNames(() =>
            this.teamRepo.runWithTournamentLocked(tournament.id, addUnderLock),
        );
        this.logger.log(`${dto.teams.length} team(s) added to tournament ${tournamentCode}`);

        // Read back rather than re-saved: saving the tournament with the teams read earlier
        // would detach those added in the meantime.
        const updated = await this.tournamentRepo.findForAdmin(
            { id: tournament.id },
            { withTeams: true, withMatches: true },
        );
        if (!updated) {
            throw new NotFoundException('Tournoi introuvable.');
        }
        return sanitizeTournament(updated);
    }

    async updateTournamentConfiguration(
        id: string,
        dto: UpdateTournamentConfigurationDto,
    ): Promise<Tournament> {
        const tournament = await this.tournamentAuthService.findWithAdminAuth(
            { id },
            dto.password,
            {
                withTeams: true,
            },
        );

        if (tournament.status !== TournamentStatus.DRAFT) {
            throw new BadRequestException(
                `Le tournoi '${dto.code}' n'est plus en état brouillon et ne peut donc pas être modifié.`,
            );
        }

        if (tournament.code !== dto.code) {
            const existingTounament: boolean = !!(await this.tournamentRepo.findByCode(dto.code));
            if (existingTounament) {
                this.logger.warn(
                    `Tournament update configuration failed: Admin want to change code '${tournament.code}' to => '${dto.code}' that already exist.`,
                );

                throw new BadRequestException(
                    `Le code de tournoi '${dto.code}' extiste déjà, veuillez renseigner un autre code.`,
                );
            }
        }

        const { competitionMode, scoreCalculation } = dto.configuration;
        if (
            competitionMode !== tournament.configuration.competitionMode ||
            scoreCalculation !== tournament.configuration.scoreCalculation
        ) {
            await this.assertScoreCalculationOffered(competitionMode, scoreCalculation);
        }
        await this.assertConsolationCountAllowed(dto.configuration);

        const mergedTournament: Tournament = {
            ...tournament,
            name: dto.name ?? tournament.name,
            code: dto.code ?? tournament.code,
            date: dto.date ?? tournament.date,
            description: dto.description ?? tournament.description,
            // Validated as a whole by the DTO and built like at creation: every stored field is
            // overwritten, nothing else from the request is kept.
            configuration: this.toTournamentConfiguration(dto.configuration),
        };

        const saved = await this.tournamentRepo.save(mergedTournament);
        this.logger.log(`Tournament ${tournament.code} configuration updated`);
        // Screens opened before the start follow the previous code, even when this save renames it.
        this.gateway.emitRostersUpdated(tournament.code, toTeamRosters(mergedTournament));
        return sanitizeTournament(saved);
    }

    async getTeamById(tournamentCode: string, teamId: string): Promise<Team> {
        const team = await this.teamRepo.findById(teamId);
        if (!team || team.tournament.code !== tournamentCode) {
            throw new NotFoundException('Équipe introuvable.');
        }
        return team;
    }

    /**
     * The team an admin is about to edit or delete. The URL and the body must name the same
     * tournament and team (the URL used to be ignored), and teams only change while the
     * tournament is a draft: afterwards their matches reference them.
     */
    async findEditableTeam(
        route: { tournamentCode: string; teamCode: string },
        dto: { code: string; password: string; teamId: string },
    ): Promise<Team> {
        if (route.tournamentCode.trim().toUpperCase() !== dto.code.trim().toUpperCase()) {
            throw new BadRequestException("Le code du tournoi ne correspond pas à l'URL.");
        }

        const tournament = await this.tournamentAuthService.findWithAdminAuth(
            { code: dto.code.trim().toUpperCase() },
            dto.password,
        );
        if (tournament.status !== TournamentStatus.DRAFT) {
            throw new BadRequestException(
                "Les équipes ne peuvent être modifiées ou supprimées qu'en phase de configuration (statut Brouillon).",
            );
        }

        const team = await this.getTeamById(tournament.code, dto.teamId);
        if (team.code !== route.teamCode) {
            throw new NotFoundException('Équipe introuvable.');
        }
        return team;
    }

    async updateTeamById(teamId: string, teamData: TournamentTeamDto): Promise<Team> {
        const team = await this.teamRepo.findById(teamId);
        if (!team) {
            throw new NotFoundException('Équipe introuvable.');
        }

        // Left alone when the payload does not mention the name; an empty one removes it.
        if (teamData.name !== undefined) {
            const newName = teamData.name.trim() || null;
            if (newName !== team.name) {
                if (newName) {
                    const others = await this.teamRepo.findNamesByTournament(team.tournament.id);
                    const otherNames = others
                        .filter((other) => other.id !== team.id)
                        .flatMap((other) => other.name ?? []);
                    if (findTakenName([newName], otherNames)) {
                        throw this.teamNameTaken(newName);
                    }
                }
                team.name = newName;
            }
        }

        // Team-level club (championship mode): update it whenever the payload carries one. Left
        // untouched when absent, so a non-championship edit never clobbers it.
        if (teamData.club !== undefined) {
            team.club = teamData.club;
        }

        if (teamData.players?.length) {
            const clubNames = [
                ...new Set(
                    teamData.players
                        .map((p) => p.club?.trim())
                        .filter((name): name is string => Boolean(name)),
                ),
            ];
            const resolvedClubs = await this.playerClubRepo.findOrCreateMany(clubNames);

            team.players = teamData.players.map((playerDto) =>
                Object.assign(new Player(), {
                    name: playerDto.name,
                    club: playerDto.club ? resolvedClubs.get(playerDto.club.trim()) : undefined,
                    team,
                    tournament: team.tournament,
                }),
            );
        }

        const saved = await this.refusingTakenNames(() => this.teamRepo.save([team]));
        this.logger.log(`Team ${team.number} updated`);
        return saved[0];
    }

    async deleteTeamById(teamId: string): Promise<void> {
        const team = await this.teamRepo.findById(teamId);
        if (!team) {
            throw new NotFoundException('Équipe introuvable.');
        }

        const { number } = team;
        await this.teamRepo.remove(team);
        this.logger.log(`Team ${number} deleted`);
    }
}
