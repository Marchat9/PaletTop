import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import {
  ChampionShipTournamentConfig,
  StructuredTournamentConfig,
  UpDownTournamentConfig,
} from 'src/app/models/tournament-configuration-detail.model';
import {
  SuperAdminTournamentConfigurationDto,
  SuperAdminTournamentOverviewDto,
} from 'src/app/services/super-admin-tournament.service';
import { Card } from 'src/app/shared/card/card';
import {
  eliminationSeedingOptions,
  pairingModeOptions,
} from 'src/app/shared/tournament-configuration/tournament-create.data';
import { competitionModeLabel } from 'src/app/utils/competition-mode.util';
import { scoreCalculationLabel } from '../../super-admin-tournament.labels';

/** One « label : value » line of a configuration card. */
interface ConfigurationFact {
  label: string;
  value: string;
}

/** One technical date; null when it has not happened yet. */
interface TechnicalDate {
  label: string;
  date: string | null;
}

const NONE = '—';

function yesNo(value: boolean | undefined): string {
  return value ? 'Oui' : 'Non';
}

function allowed(value: boolean): string {
  return value ? 'Autorisés' : 'Évités';
}

function teamsCount(count: number): string {
  return `${count} équipe${count > 1 ? 's' : ''}`;
}

function standardFacts(configuration: SuperAdminTournamentConfigurationDto): ConfigurationFact[] {
  const config = configuration.competitionConfiguration as StructuredTournamentConfig;
  const seeding = config.eliminationSeeding ?? 'pyramidal';
  const eliminated = configuration.plan?.eliminatedAfterQualifying;
  return [
    { label: 'Tours de qualification', value: `${config.numberOfQualifyingRounds ?? 0}` },
    { label: 'Consolantes', value: `${config.consolationCount ?? 0}` },
    { label: 'Challenges', value: yesNo(config.hasChallenges) },
    { label: 'Petite finale', value: yesNo(config.hasThirdPlaceMatch) },
    {
      label: 'Placement du 1er tour',
      value: eliminationSeedingOptions.find((option) => option.value === seeding)?.label ?? seeding,
    },
    {
      label: 'Points des finales',
      value: `${config.finalPointsPerGame ?? configuration.configuration.pointsPerGame}`,
    },
    {
      label: 'Éliminées après qualifs',
      value: eliminated === undefined ? NONE : teamsCount(eliminated),
    },
  ];
}

function upDownFacts(configuration: SuperAdminTournamentConfigurationDto): ConfigurationFact[] {
  const config = configuration.competitionConfiguration as UpDownTournamentConfig;
  const pairing = config.pairingMode ?? 'random';
  return [
    { label: 'Nombre de tours', value: config.numberOfRound ? `${config.numberOfRound}` : NONE },
    { label: 'Dernier tour au classement', value: yesNo(config.lastRoundByRanking) },
    {
      label: 'Appariement',
      value: pairingModeOptions.find((option) => option.value === pairing)?.label ?? pairing,
    },
  ];
}

function championshipFacts(
  configuration: SuperAdminTournamentConfigurationDto,
): ConfigurationFact[] {
  const config = configuration.competitionConfiguration as ChampionShipTournamentConfig;
  return [
    { label: 'Club à domicile', value: config.homeClub || NONE },
    { label: 'Club à l’extérieur', value: config.awayClub || NONE },
  ];
}

/** "Configuration" tab of the super-admin tournament page: general, rules, mode, technical dates. */
@Component({
  selector: 'app-tournament-configuration-tab',
  imports: [Card, DatePipe],
  templateUrl: './tournament-configuration-tab.html',
  styleUrl: './tournament-configuration-tab.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TournamentConfigurationTabComponent {
  public readonly configuration = input.required<SuperAdminTournamentConfigurationDto>();
  /** Name, code, date and description: they come with the header. */
  public readonly tournament = input.required<SuperAdminTournamentOverviewDto>();

  public readonly date = computed(() => this.tournament().date);

  public readonly generalFacts = computed<ConfigurationFact[]>(() => {
    const tournament = this.tournament();
    return [
      { label: 'Nom', value: tournament.name },
      { label: 'Code', value: tournament.code },
      { label: 'Description', value: tournament.description || NONE },
      {
        label: 'Capacité max.',
        value: teamsCount(this.configuration().configuration.maxTeamCapacity),
      },
    ];
  });

  public readonly ruleFacts = computed<ConfigurationFact[]>(() => {
    const { competitionMode, configuration } = this.configuration();
    return [
      { label: 'Mode', value: competitionModeLabel(competitionMode) },
      {
        label: 'Calcul du classement',
        value: scoreCalculationLabel(configuration.scoreCalculation),
      },
      { label: 'Points par partie', value: `${configuration.pointsPerGame}` },
      { label: 'Revanches', value: allowed(configuration.rematch) },
      { label: 'Équipes du même club', value: allowed(configuration.matchAgainstFullSameClub) },
      {
        label: 'Membres du même club',
        value: allowed(configuration.matchAgainstPartialSameClub),
      },
    ];
  });

  public readonly modeTitle = computed(
    () => `Paramètres du mode ${competitionModeLabel(this.configuration().competitionMode)}`,
  );

  public readonly modeFacts = computed<ConfigurationFact[]>(() => {
    const configuration = this.configuration();
    switch (configuration.competitionMode) {
      case 'standard':
        return standardFacts(configuration);
      case 'up_down':
        return upDownFacts(configuration);
      case 'championship':
        return championshipFacts(configuration);
    }
  });

  public readonly technicalDates = computed<TechnicalDate[]>(() => {
    const configuration = this.configuration();
    return [
      { label: 'Créé', date: configuration.createdAt },
      { label: 'Lancé', date: configuration.activatedAt },
      { label: 'Terminé', date: configuration.completedAt },
    ];
  });

  public readonly id = computed(() => this.tournament().id);
}
