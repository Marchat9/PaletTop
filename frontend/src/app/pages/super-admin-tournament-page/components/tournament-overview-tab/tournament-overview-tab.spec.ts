import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { TournamentStatus } from 'src/app/models/tournament-status.enum';
import { TournamentConfigurationDetailsDto } from 'src/app/models/tournament-configuration-detail.model';
import { SuperAdminTournamentOverviewDto } from 'src/app/services/super-admin-tournament.service';
import { TounamentTeamDto } from 'src/app/store/tournament/tournament.models';
import { TournamentOverviewTabComponent } from './tournament-overview-tab';

const STANDARD_CONFIGURATION = {
  competitionMode: 'standard',
  scoreCalculation: 'victory_goal_average',
  pointsPerGame: 13,
  maxTeamCapacity: 16,
  competitionConfiguration: { numberOfQualifyingRounds: 3, consolationCount: 0 },
} as unknown as TournamentConfigurationDetailsDto;

function overviewOf(
  teams: TounamentTeamDto[],
  configuration: TournamentConfigurationDetailsDto = STANDARD_CONFIGURATION,
): SuperAdminTournamentOverviewDto {
  return {
    id: 't1',
    code: 'ABC123',
    name: 'Tournoi',
    status: TournamentStatus.DRAFT,
    teams,
    configuration,
    progress: {
      currentRound: null,
      totalMatches: 0,
      validatedMatches: 0,
      pendingMatches: 0,
      byeMatches: 0,
    },
    topRanking: [],
  } as unknown as SuperAdminTournamentOverviewDto;
}

/** Reads the configuration card's value for the given label, without rendering the tab. */
function factValue(overview: SuperAdminTournamentOverviewDto, label: string): string | undefined {
  TestBed.configureTestingModule({ imports: [TournamentOverviewTabComponent] });
  const fixture = TestBed.createComponent(TournamentOverviewTabComponent);
  fixture.componentRef.setInput('overview', overview);
  return fixture.componentInstance.configurationFacts().find((fact) => fact.label === label)?.value;
}

describe('TournamentOverviewTabComponent', () => {
  // Same rule as the Teams tab: the team club counts as much as its players' clubs.
  it('counts the team clubs along with the player clubs, without duplicates', () => {
    const teams: TounamentTeamDto[] = [
      {
        id: 'a',
        number: 1,
        name: 'A',
        club: 'Vannes',
        players: [{ id: 'p1', name: 'Léa', club: 'Rennes' }],
      },
      {
        id: 'b',
        number: 2,
        name: 'B',
        players: [
          { id: 'p2', name: 'Tom', club: 'Nantes' },
          { id: 'p3', name: 'Zoé', club: 'Rennes' },
        ],
      },
      { id: 'c', number: 1, name: 'C', club: 'Nantes', players: [{ id: 'p4', name: 'Max' }] },
    ];

    expect(factValue(overviewOf(teams), 'Clubs représentés')).toBe('3');
  });

  it('shows a dash for the championship clubs that are not set yet', () => {
    const championship = {
      ...STANDARD_CONFIGURATION,
      competitionMode: 'championship',
      competitionConfiguration: {},
    } as unknown as TournamentConfigurationDetailsDto;

    expect(factValue(overviewOf([], championship), 'Clubs')).toBe('— / —');
  });
});
