import { describe, expect, it, vi } from 'vitest';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import { Tournament } from 'src/entities/tournament.entity';
import { AppSettingKey } from 'src/enum/app-setting.enum';
import { TournamentStatus } from 'src/enum/status.enum';
import { CompetitionMode, ScoreCalculation, TeamDisplay } from 'src/enum/tounament.enum';
import { NotificationEventType } from 'src/modules/notifications/notification-event.types';
import { CreateTournamentDto } from '../dto/create-tournament.dto';
import { AddMultipleTeamsToTournamentDto } from '../dto/add-team-to-tournament.dto';
import { UpdateTournamentConfigurationDto } from '../dto/update-tournament-configuration.dto';
import { TournamentStrategyFactory } from '../strategies/tournament-strategy.factory';
import { TournamentsService } from './tournaments.service';

const MAX_CONSOLATIONS = 4;

const publish = vi.fn();

const structuredCompetition = {
    numberOfQualifyingRounds: 4,
    consolationCount: 1,
    hasChallenges: false,
    hasThirdPlaceMatch: false,
};

function configuration(
    competitionMode: CompetitionMode,
    competitionConfiguration: object,
    maxTeamCapacity = 8,
) {
    return {
        maxTeamCapacity,
        scoreCalculation: ScoreCalculation.VICTORY_GOAL_AVERAGE,
        pointsPerGame: 13,
        competitionMode,
        competitionConfiguration,
    };
}

function setup(stored: Partial<Tournament> = {}) {
    const tournament = {
        id: 'T1',
        code: 'OPEN',
        name: 'Open',
        status: TournamentStatus.DRAFT,
        teams: [],
        configuration: configuration(CompetitionMode.STANDARD, structuredCompetition),
        ...stored,
    } as unknown as Tournament;

    // What the database holds, which the tournament read before the lock may not reflect.
    const storedTeams: object[] = [...((stored.teams as object[] | undefined) ?? [])];
    const tournamentRepo = {
        findForAdmin: vi.fn(async () => ({ ...tournament, teams: [...storedTeams] })),
        create: vi.fn((data: object) => data),
        save: vi.fn(async (data: object) => data),
        findByCode: vi.fn(async () => null),
        findWithRelations: vi.fn(async (): Promise<Tournament | null> => tournament),
    };
    const gateway = {
        emitTeamsUpdated: vi.fn(),
        emitRostersUpdated: vi.fn(),
        emitTournamentUpdated: vi.fn(),
    };
    const sessionService = {
        buildTournamentStatus: vi.fn(async () => ({ phaseName: 'Qualifications' })),
    };
    const teamRepo = {
        create: vi.fn((data: object) => data),
        save: vi.fn(async (teams: object[]) => teams),
        findById: vi.fn(async (id: string) => {
            const team = storedTeams.find((t) => (t as { id: string }).id === id);
            return team ? { ...team, tournament } : null;
        }),
        findNamesByTournament: vi.fn(async () => [...storedTeams]),
        runWithTournamentLocked: vi.fn(
            async (_id: string, work: (locked: object) => Promise<unknown>) =>
                work({
                    teams: [...storedTeams],
                    save: async (added: object[]) => {
                        storedTeams.push(...added);
                        return added;
                    },
                }),
        ),
    };
    const playerClubRepo = { findOrCreateMany: vi.fn(async () => new Map()) };
    const authService = { findWithAdminAuth: vi.fn(async () => tournament) };
    const appSettings = {
        get: vi.fn(async (key: AppSettingKey) => {
            if (key === AppSettingKey.MAX_CONSOLATION_COUNT) return MAX_CONSOLATIONS;
            if (key === AppSettingKey.SCORE_CALCULATIONS_BY_MODE) {
                return Object.fromEntries(
                    Object.values(CompetitionMode).map((mode) => [
                        mode,
                        Object.values(ScoreCalculation),
                    ]),
                );
            }
            throw new Error(`unexpected setting ${key}`);
        }),
    };
    const adminPassword = { hash: vi.fn(async () => 'hash') };
    const factory = new TournamentStrategyFactory(
        {} as never,
        {} as never,
        {} as never,
        {} as never,
    );

    const service = new TournamentsService(
        tournamentRepo as never,
        teamRepo as never,
        playerClubRepo as never,
        authService as never,
        sessionService as never,
        factory,
        gateway as never,
        appSettings as never,
        adminPassword as never,
        { publish } as never,
    );
    return { service, tournament, tournamentRepo, teamRepo, storedTeams, gateway, authService };
}

function teams(count: number) {
    return Array.from({ length: count }, (_, i) => ({ name: `New ${i}`, players: [] }));
}

function registered(count: number) {
    return Array.from({ length: count }, (_, i) => ({
        id: `t${i}`,
        code: `${1000 + i}`,
        name: `Team ${i}`,
        number: i + 1,
    }));
}

describe('TournamentsService.addTeams capacity', () => {
    it('lets a structured tournament register above its target team count', async () => {
        const { service } = setup({ teams: registered(8) as never });
        const dto = { password: 'pw', teams: teams(3) } as AddMultipleTeamsToTournamentDto;

        const saved = await service.addTeams('OPEN', dto);
        expect(saved.teams).toHaveLength(11);
    });

    it('still caps a structured tournament at the absolute maximum of 256 teams', async () => {
        const { service } = setup({ teams: registered(255) as never });

        await expect(
            service.addTeams('OPEN', { password: 'pw', teams: teams(1) } as never),
        ).resolves.toBeDefined();
        await expect(
            service.addTeams('OPEN', { password: 'pw', teams: teams(1) } as never),
        ).rejects.toThrow('Capacité maximale atteinte : 256 équipes');
    });

    it('keeps the target as a hard cap for the up-down mode', async () => {
        const { service } = setup({
            teams: registered(8) as never,
            configuration: configuration(CompetitionMode.UP_DOWN, {}) as never,
        });

        await expect(
            service.addTeams('OPEN', { password: 'pw', teams: teams(1) } as never),
        ).rejects.toThrow(
            'Capacité maximale atteinte : 8 équipes pour ce tournoi (8 déjà inscrites).',
        );
    });
});

describe('TournamentsService.addTeams concurrency', () => {
    const add = { password: 'pw', teams: [{ players: [] }] } as never;

    it('never saves the tournament again, which would detach the teams added meanwhile', async () => {
        const { service, tournamentRepo, teamRepo } = setup();

        await service.addTeams('OPEN', add);

        expect(teamRepo.runWithTournamentLocked).toHaveBeenCalledWith('T1', expect.any(Function));
        expect(tournamentRepo.save).not.toHaveBeenCalled();
    });

    it('numbers and answers from the teams stored when the lock is taken', async () => {
        const { service, storedTeams } = setup();
        storedTeams.push({ id: 'other', code: '1234', name: null, number: 4 });

        const saved = await service.addTeams('OPEN', add);

        expect(saved.teams.map((team) => team.number)).toEqual([4, 5]);
    });

    it('counts the capacity from the teams stored when the lock is taken', async () => {
        const { service, storedTeams } = setup({
            configuration: configuration(CompetitionMode.UP_DOWN, {}, 1) as never,
        });
        storedTeams.push({ id: 'other', code: '1234', name: null, number: 1 });

        await expect(service.addTeams('OPEN', add)).rejects.toThrow('Capacité maximale atteinte');
    });
});

describe('TournamentsService.addTeams numbers', () => {
    const existing = [
        { id: 't1', code: '1001', name: null, number: 1 },
        { id: 't3', code: '1003', name: 'Les As', number: 3 },
    ];

    async function addedNumbers(names: (string | undefined)[]) {
        const { service } = setup({ teams: [...existing] as never });
        const dto = { password: 'pw', teams: names.map((name) => ({ name, players: [] })) };
        const saved = await service.addTeams('OPEN', dto as never);
        return saved.teams.slice(existing.length).map((team) => team.number);
    }

    it('never reuses the number of an existing team', async () => {
        expect(await addedNumbers([undefined])).toEqual([4]);
    });

    it('numbers the teams of one batch in order, named or not', async () => {
        expect(await addedNumbers([undefined, 'Les Rois', undefined])).toEqual([4, 5, 6]);
    });
});

/** What Postgres raises when two writes race for the same name. */
function nameViolation() {
    return new QueryFailedError('INSERT', [], {
        code: '23505',
        constraint: 'UQ_team_tournament_name',
    } as never);
}

describe('TournamentsService unique team names', () => {
    const existing = [
        { id: 't1', code: '1001', name: 'Les As', number: 1 },
        { id: 't2', code: '1002', name: null, number: 2 },
    ];

    function add(service: TournamentsService, ...names: (string | undefined)[]) {
        const dto = { password: 'pw', teams: names.map((name) => ({ name, players: [] })) };
        return service.addTeams('OPEN', dto as never);
    }

    async function addedNames(...names: (string | undefined)[]) {
        const { service } = setup({ teams: [...existing] as never });
        const saved = await add(service, ...names);
        return saved.teams.slice(existing.length).map((team) => team.name);
    }

    it('refuses a name already used, whatever its case and surrounding spaces', async () => {
        const { service, storedTeams } = setup({ teams: [...existing] as never });

        await expect(add(service, 'Autres', '  les as ')).rejects.toThrow(
            new ConflictException("Le nom d'équipe « les as » existe déjà."),
        );
        expect(storedTeams).toHaveLength(existing.length);
    });

    it('refuses the same name twice in one request', async () => {
        const { service, storedTeams } = setup();

        await expect(add(service, 'Les As', 'LES AS')).rejects.toThrow(ConflictException);
        expect(storedTeams).toHaveLength(0);
    });

    it('stores a typed name without its surrounding spaces', async () => {
        expect(await addedNames('  Les Rois  ')).toEqual(['Les Rois']);
    });

    it('leaves a team without name when none is given, or only spaces', async () => {
        expect(await addedNames(undefined, '   ')).toEqual([null, null]);
    });

    it('lets several teams go without name, whatever the unique index says', async () => {
        const { service } = setup({ teams: [...existing] as never });

        await expect(add(service, undefined, undefined)).resolves.toBeDefined();
    });

    it('gives a team a name, whatever it had before', async () => {
        const { service } = setup({ teams: [...existing] as never });

        const saved = await service.updateTeamById('t2', { name: 'Les Rois' } as never);

        expect(saved.name).toBe('Les Rois');
    });

    it('removes the name of a team when an edit sends an empty one', async () => {
        const { service } = setup({ teams: [...existing] as never });

        const saved = await service.updateTeamById('t1', { name: '  ' } as never);

        expect(saved.name).toBeNull();
    });

    it('keeps the name when an edit does not mention it', async () => {
        const { service } = setup({ teams: [...existing] as never });

        const saved = await service.updateTeamById('t1', { club: 'Nantes' } as never);

        expect(saved.name).toBe('Les As');
    });

    it('answers a conflict when the database refuses the name', async () => {
        const { service, teamRepo } = setup();
        teamRepo.runWithTournamentLocked.mockRejectedValueOnce(nameViolation());

        await expect(add(service, 'Les As')).rejects.toThrow(ConflictException);
    });

    it('refuses to rename a team to the name of another', async () => {
        const { service, teamRepo } = setup({ teams: [...existing] as never });

        await expect(service.updateTeamById('t2', { name: 'LES AS ' } as never)).rejects.toThrow(
            new ConflictException("Le nom d'équipe « LES AS » existe déjà."),
        );
        expect(teamRepo.save).not.toHaveBeenCalled();
    });

    it('lets a team change the case of its own name', async () => {
        const { service } = setup({ teams: [...existing] as never });

        const saved = await service.updateTeamById('t1', { name: 'les as' } as never);

        expect(saved.name).toBe('les as');
    });

    it('answers a conflict when the database refuses a new name', async () => {
        const { service, teamRepo } = setup({ teams: [...existing] as never });
        teamRepo.save.mockRejectedValueOnce(nameViolation());

        await expect(service.updateTeamById('t1', { name: 'Les Rois' } as never)).rejects.toThrow(
            ConflictException,
        );
    });
});

describe('TournamentsService show players setting', () => {
    const listed = [
        { id: 'a', code: '1001', name: 'Les As', number: 1, players: [{ name: 'Ana' }] },
    ];

    function creation(teamDisplay?: TeamDisplay): CreateTournamentDto {
        return {
            name: 'Open',
            code: 'OPEN',
            adminPassword: 'pw',
            date: new Date(),
            configuration: {
                ...configuration(CompetitionMode.STANDARD, structuredCompetition),
                teamDisplay,
            },
        } as unknown as CreateTournamentDto;
    }

    function running(teamDisplay = TeamDisplay.NUMBER_PLAYERS) {
        return setup({
            status: TournamentStatus.ACTIVE,
            teams: listed as never,
            date: new Date(),
            createdAt: new Date(),
            configuration: {
                ...configuration(CompetitionMode.STANDARD, structuredCompetition),
                teamDisplay,
            } as never,
        });
    }

    it('shows the number and the players unless the creation says otherwise', async () => {
        const byDefault = await setup().service.create(creation());
        expect(byDefault.configuration.teamDisplay).toBe(TeamDisplay.NUMBER_PLAYERS);
        const named = await setup().service.create(creation(TeamDisplay.NAME));
        expect(named.configuration.teamDisplay).toBe(TeamDisplay.NAME);
    });

    it('changes it on a running tournament and tells every open screen', async () => {
        const { service, tournamentRepo, gateway } = running();

        const result = await service.updateDisplay('OPEN', {
            password: 'pw',
            teamDisplay: TeamDisplay.NAME,
        });

        expect(result.tournament.configuration.teamDisplay).toBe(TeamDisplay.NAME);
        expect(tournamentRepo.save).toHaveBeenCalledTimes(1);
        expect(gateway.emitRostersUpdated).toHaveBeenCalledWith('OPEN', {
            teamDisplay: TeamDisplay.NAME,
            rosters: [],
        });
        expect(gateway.emitTournamentUpdated).toHaveBeenCalledWith(
            'OPEN',
            expect.objectContaining({ tournamentStatus: { phaseName: 'Qualifications' } }),
        );
    });

    it('tells the screens already open when a draft changes it, on the code they follow', async () => {
        const { service, gateway } = setup({
            status: TournamentStatus.DRAFT,
            teams: listed as never,
            configuration: configuration(CompetitionMode.STANDARD, structuredCompetition) as never,
        });
        const update = (teamDisplay: TeamDisplay) =>
            service.updateTournamentConfiguration('t1', {
                password: 'pw',
                code: 'NEW1',
                configuration: { ...creation(teamDisplay).configuration },
            } as never);

        await update(TeamDisplay.NAME);
        expect(gateway.emitRostersUpdated).toHaveBeenLastCalledWith('OPEN', {
            teamDisplay: TeamDisplay.NAME,
            rosters: [],
        });

        await update(TeamDisplay.PLAYERS);
        expect(gateway.emitRostersUpdated).toHaveBeenLastCalledWith('OPEN', {
            teamDisplay: TeamDisplay.PLAYERS,
            rosters: [{ teamId: 'a', players: ['Ana'] }],
        });
    });

    it('saves nothing on a wrong password', async () => {
        const { service, tournamentRepo, gateway, authService } = running();
        authService.findWithAdminAuth.mockRejectedValueOnce(new Error('unauthorized'));

        await expect(
            service.updateDisplay('OPEN', { password: 'no', teamDisplay: TeamDisplay.NAME }),
        ).rejects.toThrow('unauthorized');
        expect(tournamentRepo.save).not.toHaveBeenCalled();
        expect(gateway.emitRostersUpdated).not.toHaveBeenCalled();
    });

    it('sends the rosters again with the team names after a team change', async () => {
        const { service, gateway } = running();

        await service.broadcastTeamNames('OPEN');

        expect(gateway.emitRostersUpdated).toHaveBeenCalledWith('OPEN', {
            teamDisplay: TeamDisplay.NUMBER_PLAYERS,
            rosters: [{ teamId: 'a', players: ['Ana'] }],
        });
    });

    it('serves no roster for a hidden tournament and refuses an unknown code', async () => {
        await expect(running(TeamDisplay.NAME).service.findTeamRosters('OPEN')).resolves.toEqual({
            teamDisplay: TeamDisplay.NAME,
            rosters: [],
        });
        const unknown = running();
        unknown.tournamentRepo.findWithRelations.mockResolvedValueOnce(null);
        await expect(unknown.service.findTeamRosters('NOPE')).rejects.toThrow(
            'Tournoi introuvable',
        );
    });
});

describe('TournamentsService max consolations', () => {
    function createDto(consolationCount: number): CreateTournamentDto {
        return {
            name: 'Open',
            code: 'OPEN',
            adminPassword: 'pw',
            date: new Date('2026-11-23'),
            configuration: configuration(CompetitionMode.STANDARD, {
                ...structuredCompetition,
                consolationCount,
            }),
        } as unknown as CreateTournamentDto;
    }

    function updateDto(consolationCount: number): UpdateTournamentConfigurationDto {
        const { adminPassword: _adminPassword, ...rest } = createDto(consolationCount);
        return { ...rest, password: 'pw' } as unknown as UpdateTournamentConfigurationDto;
    }

    it('refuses to create a tournament with more consolations than the setting', async () => {
        const { service, tournamentRepo } = setup();
        const creation = service.create(createDto(MAX_CONSOLATIONS + 1));

        await expect(creation).rejects.toThrow(BadRequestException);
        await expect(creation).rejects.toThrow(`Au maximum ${MAX_CONSOLATIONS} consolantes.`);
        expect(tournamentRepo.save).not.toHaveBeenCalled();
    });

    it('creates a tournament with as many consolations as the setting', async () => {
        const { service } = setup();
        const saved = await service.create(createDto(MAX_CONSOLATIONS));
        expect(saved.configuration.competitionConfiguration).toEqual({
            ...structuredCompetition,
            consolationCount: MAX_CONSOLATIONS,
            eliminationSeeding: 'pyramidal',
            finalPointsPerGame: 15,
        });
    });

    it('tells the super-admin about a created tournament, with the IP it comes from', async () => {
        publish.mockClear();
        const { service } = setup();

        await service.create(createDto(MAX_CONSOLATIONS), '1.2.3.4');

        expect(publish).toHaveBeenCalledWith({
            type: NotificationEventType.TOURNAMENT_CREATED,
            ip: '1.2.3.4',
            name: 'Open',
            competitionMode: CompetitionMode.STANDARD,
            date: new Date('2026-11-23'),
        });
    });

    it('tells nothing when the creation is refused', async () => {
        publish.mockClear();
        const { service } = setup();

        await expect(service.create(createDto(MAX_CONSOLATIONS + 1), '1.2.3.4')).rejects.toThrow();
        expect(publish).not.toHaveBeenCalled();
    });

    it('refuses to update a tournament with more consolations than the setting', async () => {
        const { service, tournamentRepo } = setup();
        const update = service.updateTournamentConfiguration('T1', updateDto(MAX_CONSOLATIONS + 1));

        await expect(update).rejects.toThrow(`Au maximum ${MAX_CONSOLATIONS} consolantes.`);
        expect(tournamentRepo.save).not.toHaveBeenCalled();
    });

    // The update used to store the raw request: it now goes through the same extraction.
    it('stores only the extracted configuration on update', async () => {
        const { service } = setup();
        const dto = updateDto(2);
        dto.configuration.competitionConfiguration = {
            ...structuredCompetition,
            consolationCount: 2,
            plan: { teamCount: 3 },
            eliminatedAfterQualifying: 2,
        } as never;

        const saved = await service.updateTournamentConfiguration('T1', dto);
        expect(saved.configuration.competitionConfiguration).toEqual({
            ...structuredCompetition,
            consolationCount: 2,
            eliminationSeeding: 'pyramidal',
            finalPointsPerGame: 15,
        });
    });
});

describe('TournamentsService.findByTournamentCodeAndTeamCode', () => {
    function build(tournament: object | null) {
        const findWithRelations = vi.fn(async () => tournament);
        const service = new TournamentsService(
            { findWithRelations } as never,
            {} as never,
            {} as never,
            {} as never,
            {} as never,
            {} as never,
            {} as never,
            {} as never,
            {} as never,
            {} as never,
        );
        return { service, findWithRelations };
    }

    function stored() {
        return {
            id: 'T1',
            code: 'OPEN',
            name: 'Open',
            adminPassword: 'secret-hash',
            // Loaded entities hold their matches and sessions when asked for: never for a player.
            matches: [{ id: 'm1' }],
            matchsSessions: [{ id: 's1', matches: [{ id: 'm1' }] }],
            teams: [
                {
                    id: 'a',
                    code: '1111',
                    name: 'Les Rouges',
                    club: 'Club 1',
                    players: [{ id: 'p1', name: 'Ana' }],
                },
                {
                    id: 'b',
                    code: '2222',
                    name: 'Les Bleus',
                    club: 'Club 2',
                    players: [{ id: 'p2', name: 'Bob' }],
                },
            ],
        };
    }

    it('loads the teams only: neither the matches nor the sessions of the tournament', async () => {
        const { service, findWithRelations } = build(stored());

        await service.findByTournamentCodeAndTeamCode('OPEN', '1111');

        expect(findWithRelations).toHaveBeenCalledWith({ code: 'OPEN' }, { withTeams: true });
    });

    it('sends the own team in full, with its code', async () => {
        const { service } = build(stored());

        const result = await service.findByTournamentCodeAndTeamCode('OPEN', '1111');

        expect(result.teams[0]).toMatchObject({
            id: 'a',
            code: '1111',
            name: 'Les Rouges',
            players: [{ id: 'p1', name: 'Ana' }],
        });
    });

    it('reduces the other teams to their id and name, without code nor players', async () => {
        const { service } = build(stored());

        const result = await service.findByTournamentCodeAndTeamCode('OPEN', '1111');

        expect(result.teams[1]).toEqual({ id: 'b', name: 'Les Bleus', players: [] });
        expect(JSON.stringify(result)).not.toMatch(/2222|Bob|Club 2/);
    });

    it('sends no match, however many the tournament holds', async () => {
        const { service } = build(stored());

        const result = await service.findByTournamentCodeAndTeamCode('OPEN', '1111');

        expect(result.matches).toBeUndefined();
        expect(result.matchsSessions).toBeUndefined();
        expect(JSON.stringify(result)).not.toContain('"matches"');
    });

    it('never sends the admin password hash', async () => {
        const { service } = build(stored());

        const result = await service.findByTournamentCodeAndTeamCode('OPEN', '1111');

        expect(JSON.stringify(result)).not.toContain('secret-hash');
    });

    it('refuses an unknown tournament or an unknown team code', async () => {
        await expect(
            build(null).service.findByTournamentCodeAndTeamCode('NOPE', '1111'),
        ).rejects.toThrow('Tournoi ou équipe introuvable');
        await expect(
            build(stored()).service.findByTournamentCodeAndTeamCode('OPEN', '9999'),
        ).rejects.toThrow('Tournoi ou équipe introuvable');
    });
});
