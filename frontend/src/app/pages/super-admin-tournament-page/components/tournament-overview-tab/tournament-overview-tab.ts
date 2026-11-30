import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { TournamentStatus } from 'src/app/models/tournament-status.enum';
import {
  ChampionShipTournamentConfig,
  StructuredTournamentConfig,
  TournamentConfigurationDetailsDto,
  UpDownTournamentConfig,
} from 'src/app/models/tournament-configuration-detail.model';
import { SuperAdminTournamentOverviewDto } from 'src/app/services/super-admin-tournament.service';
import { Button } from 'src/app/shared/button/button';
import { Card } from 'src/app/shared/card/card';
import { Leaderboard } from 'src/app/shared/leaderboard/leaderboard';
import { MetricTileComponent } from 'src/app/shared/metric-tile/metric-tile';
import { toTournamentLeaderboard } from 'src/app/utils/leaderboard.util';
import { competitionModeLabel } from 'src/app/utils/competition-mode.util';
import { scoreCalculationLabel } from '../../super-admin-tournament.labels';

/** One « label : value » line of the configuration card. */
interface OverviewFact {
  label: string;
  value: string;
}

/** One moment of the timeline; `date` is null when it has not happened yet. */
interface OverviewTimelineStep {
  label: string;
  date: string | null;
}

const NOT_YET = '—';

/** Round-related line of the configuration, which depends on the competition mode. */
function roundsFact(configuration: TournamentConfigurationDetailsDto): OverviewFact {
  switch (configuration.competitionMode) {
    case 'standard': {
      const config = configuration.competitionConfiguration as StructuredTournamentConfig;
      const qualifying = `${config.numberOfQualifyingRounds ?? 0}`;
      const consolations = config.consolationCount ?? 0;
      return {
        label: 'Tours de qualif.',
        value: consolations > 0 ? `${qualifying} + ${consolations} consolante(s)` : qualifying,
      };
    }
    case 'up_down': {
      const config = configuration.competitionConfiguration as UpDownTournamentConfig;
      return { label: 'Nombre de tours', value: `${config.numberOfRound ?? NOT_YET}` };
    }
    case 'championship': {
      const config = configuration.competitionConfiguration as ChampionShipTournamentConfig;
      return {
        label: 'Clubs',
        value: `${config.homeClub || NOT_YET} / ${config.awayClub || NOT_YET}`,
      };
    }
  }
}

/** "Overview" tab of the super-admin tournament page: progress, top 5, configuration, timeline. */
@Component({
  selector: 'app-tournament-overview-tab',
  imports: [Button, Card, DatePipe, Leaderboard, MetricTileComponent],
  templateUrl: './tournament-overview-tab.html',
  styleUrl: './tournament-overview-tab.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TournamentOverviewTabComponent {
  public readonly overview = input.required<SuperAdminTournamentOverviewDto>();

  public readonly statusChangeRequested = output<void>();
  public readonly passwordResetRequested = output<void>();
  public readonly deleteRequested = output<void>();

  private readonly progress = computed(() => this.overview().progress);

  public readonly currentRound = computed(() => {
    const round = this.progress().currentRound;
    if (round === null) {
      return NOT_YET;
    }
    // Only an up-down tournament knows its number of rounds in advance.
    const configuration = this.overview().configuration;
    const total =
      configuration.competitionMode === 'up_down'
        ? (configuration.competitionConfiguration as UpDownTournamentConfig).numberOfRound
        : undefined;
    return total ? `${round} / ${total}` : `${round}`;
  });

  /** Byes have no score to enter: they are counted apart. */
  public readonly validatedMatches = computed(() => {
    const progress = this.progress();
    return `${progress.validatedMatches} / ${progress.totalMatches - progress.byeMatches}`;
  });
  public readonly pendingMatches = computed(() => `${this.progress().pendingMatches}`);
  public readonly byeMatches = computed(() => `${this.progress().byeMatches}`);

  public readonly rankingTitle = computed(() =>
    this.overview().status === TournamentStatus.FINISHED
      ? 'Classement final (top 5)'
      : 'Classement provisoire (top 5)',
  );
  public readonly ranking = computed(() =>
    toTournamentLeaderboard(
      this.overview().topRanking,
      this.overview().configuration.scoreCalculation,
    ),
  );

  public readonly configurationFacts = computed<OverviewFact[]>(() => {
    const { configuration, teams } = this.overview();
    const playersPerTeam = Math.max(0, ...teams.map((team) => team.players.length));
    // The team club counts too, as in the Teams tab.
    const clubs = new Set(
      teams
        .flatMap((team) => [team.club, ...team.players.map((player) => player.club)])
        .filter((club) => !!club),
    );
    return [
      { label: 'Mode', value: competitionModeLabel(configuration.competitionMode) },
      {
        label: 'Calcul du classement',
        value: scoreCalculationLabel(configuration.scoreCalculation),
      },
      { label: 'Points pour gagner', value: `${configuration.pointsPerGame}` },
      roundsFact(configuration),
      { label: 'Équipes', value: `${teams.length} / ${configuration.maxTeamCapacity}` },
      { label: 'Joueurs / équipe', value: playersPerTeam ? `${playersPerTeam}` : NOT_YET },
      { label: 'Clubs représentés', value: `${clubs.size}` },
    ];
  });

  public readonly timeline = computed<OverviewTimelineStep[]>(() => {
    const overview = this.overview();
    return [
      { label: 'Créé', date: overview.createdAt },
      { label: 'Lancé', date: overview.activatedAt },
      { label: 'Dernière saisie de score', date: overview.lastScoreAt },
      { label: 'Terminé', date: overview.completedAt },
    ];
  });
}
