import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import {
  CompetitionMode,
  SpecificTournamentConfig,
} from 'src/app/models/tournament-configuration-detail.model';
import { TournamentPlan } from 'src/app/models/tournament-plan.model';
import {
  SuperAdminTournamentConfigurationDto,
  SuperAdminTournamentOverviewDto,
} from 'src/app/services/super-admin-tournament.service';
import { TournamentConfigurationTabComponent } from './tournament-configuration-tab';

/** Just what the "General" card needs of the header's tournament. */
const TOURNAMENT = {
  id: 't1',
  code: 'ABC123',
  name: 'Tournoi du dimanche',
  description: '',
  date: '2026-11-30T00:00:00.000Z',
} as unknown as SuperAdminTournamentOverviewDto;

function configuration(
  competitionMode: CompetitionMode,
  competitionConfiguration: SpecificTournamentConfig,
  plan: TournamentPlan | null = null,
): SuperAdminTournamentConfigurationDto {
  return {
    competitionMode,
    configuration: {
      maxTeamCapacity: 16,
      scoreCalculation: 'victory_goal_average',
      pointsPerGame: 11,
      rematch: false,
      matchAgainstFullSameClub: true,
      matchAgainstPartialSameClub: false,
      competitionMode,
      competitionConfiguration,
    },
    competitionConfiguration,
    plan,
    createdAt: '2026-11-01T10:00:00.000Z',
    activatedAt: null,
    completedAt: null,
  };
}

/** The facts of the mode card as rendered, « label: value ». */
function modeFacts(config: SuperAdminTournamentConfigurationDto): string[] {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({ imports: [TournamentConfigurationTabComponent] });
  const fixture = TestBed.createComponent(TournamentConfigurationTabComponent);
  fixture.componentRef.setInput('configuration', config);
  fixture.componentRef.setInput('tournament', TOURNAMENT);
  fixture.detectChanges();
  // The mode card is the third one: General, Rules, Mode, Technical dates.
  const modeCard = (fixture.nativeElement as HTMLElement).querySelectorAll('dl.facts')[2];
  return [...modeCard.querySelectorAll('.fact')].map(
    (fact) =>
      `${fact.querySelector('dt')?.textContent?.trim()}: ${fact.querySelector('dd')?.textContent?.trim()}`,
  );
}

describe('TournamentConfigurationTabComponent', () => {
  it('shows the structured tournament settings', () => {
    const facts = modeFacts(
      configuration(
        'standard',
        {
          numberOfQualifyingRounds: 4,
          consolationCount: 2,
          hasChallenges: true,
          hasThirdPlaceMatch: false,
          eliminationSeeding: 'random',
          finalPointsPerGame: 13,
        },
        { eliminatedAfterQualifying: 1 } as TournamentPlan,
      ),
    );

    expect(facts).toEqual([
      'Tours de qualification: 4',
      'Consolantes: 2',
      'Challenges: Oui',
      'Petite finale: Non',
      'Placement du 1er tour: Aléatoire',
      'Points des finales: 13',
      'Éliminées après qualifs: 1 équipe',
    ]);
  });

  // Tournaments created before these options: pyramidal seeding, finals at the usual points.
  it('falls back to the defaults of an older structured tournament without plan', () => {
    const facts = modeFacts(configuration('standard', {}));

    expect(facts).toContain('Placement du 1er tour: Pyramidal');
    expect(facts).toContain('Points des finales: 11');
    expect(facts).toContain('Éliminées après qualifs: —');
  });

  it('shows the up / down settings', () => {
    const facts = modeFacts(
      configuration('up_down', {
        numberOfRound: 6,
        lastRoundByRanking: true,
        pairingMode: 'dutch',
      }),
    );

    expect(facts).toEqual([
      'Nombre de tours: 6',
      'Dernier tour au classement: Oui',
      'Appariement: Gagnant/Perdant',
    ]);
  });

  it('falls back to a random pairing for an older up / down tournament', () => {
    expect(modeFacts(configuration('up_down', {}))).toEqual([
      'Nombre de tours: —',
      'Dernier tour au classement: Non',
      'Appariement: Aléatoire',
    ]);
  });

  it('shows the championship clubs, with a dash for a missing one', () => {
    expect(modeFacts(configuration('championship', { homeClub: 'Nantes', awayClub: '' }))).toEqual([
      'Club à domicile: Nantes',
      'Club à l’extérieur: —',
    ]);
  });
});
