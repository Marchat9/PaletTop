import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { Nullable } from 'src/app/models/nullable.model';
import { UpDownTournamentConfig } from 'src/app/models/tournament-configuration-detail.model';
import { Button } from 'src/app/shared/button/button';
import { GuidedStep } from 'src/app/shared/guided-step/guided-step';
import { Icon } from 'src/app/shared/icon/icon';
import {
  LeaderboardPodium,
  PodiumStepView,
} from 'src/app/shared/leaderboard-podium/leaderboard-podium';
import { TournamentDto } from 'src/app/store/tournament/tournament.models';
import {
  CHAMPIONSHIP_TEAMS_PER_CLUB,
  championshipStartBlocker,
} from 'src/app/utils/championship-start.util';
import { registeredTeamsLabel, registrationCapacity } from 'src/app/utils/team-capacity.util';
import {
  TournamentGuidedStep,
  tournamentGuidedStep,
} from 'src/app/utils/tournament-guided-step.util';
import { canImportTeams } from '../tournament-team-configuration-card/team-config/team-import.utils';

/** Below this, there is nobody to play against. */
export const MIN_TEAMS_TO_START = 2;

export const PDF_NOTE =
  "Les PDF ne contiennent que les matchs déjà joués. Les matchs pas encore saisis n'y figurent pas.";

const KNOCKOUT_LAUNCH_LABELS: Record<string, string> = {
  'Quarts de finale': 'Lancer les quarts de finale',
  'Demi-finales': 'Lancer les demi-finales',
  Finale: 'Lancer la finale',
};

/** « Lancer … » button of a round of the plan, from the label the plan gives it; null if unnamed. */
function plannedLaunchLabel(planLabel: string): Nullable<string> {
  const qualification = planLabel.match(/^Phase qualificative (\d+)\//);
  if (qualification) {
    return `Lancer la qualification ${qualification[1]}`;
  }
  const elimination = planLabel.match(/^Élimination (\d+)$/);
  if (elimination) {
    return `Lancer les éliminations ${elimination[1]}`;
  }
  return KNOCKOUT_LAUNCH_LABELS[planLabel] ?? null;
}

/**
 * The « Prochaine étape » card of the tournament admin: one big action for the current step
 * (prepare, play the rounds, finish, over) and the other possible actions underneath. It only
 * shows what the page gives it and emits what the admin asks for.
 */
@Component({
  selector: 'app-tournament-next-step',
  imports: [Button, Icon, GuidedStep, LeaderboardPodium],
  templateUrl: './tournament-next-step.html',
  styleUrl: './tournament-next-step.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TournamentNextStep {
  // ======= Input / Output =======
  public readonly tournament = input<Nullable<TournamentDto>>(null);
  public readonly startLoading = input<boolean>(false);
  /** Matches of the current round still without a score (byes do not count). */
  public readonly unscoredCount = input<number>(0);
  public readonly canGenerateNext = input<boolean>(false);
  public readonly nextLoading = input<boolean>(false);
  /** Number of the round « Lancer » would start; null when unknown. */
  public readonly nextRoundNumber = input<Nullable<number>>(null);
  /** The last round is done: the tournament can be finished. */
  public readonly canFinish = input<boolean>(false);
  public readonly completeLoading = input<boolean>(false);
  /** A round can be cancelled: the current one is not the first. */
  public readonly canCancelRound = input<boolean>(false);
  public readonly cancelLoading = input<boolean>(false);
  /** Top of the final ranking, shown once the tournament is over. */
  public readonly winnersPodium = input<PodiumStepView[]>([]);
  /** The settings can only be read: the tournament has started. */
  public readonly settingsReadOnly = input<boolean>(false);
  public readonly rankingDownloading = input<boolean>(false);
  public readonly matchesDownloading = input<boolean>(false);

  public readonly addTeam = output<void>();
  public readonly importTeams = output<void>();
  public readonly startTournament = output<void>();
  public readonly nextRound = output<void>();
  public readonly cancelRound = output<void>();
  public readonly finishTournament = output<void>();
  public readonly openSettings = output<void>();
  public readonly downloadRanking = output<void>();
  public readonly downloadMatches = output<void>();
  public readonly backHome = output<void>();
  // ==============================

  public readonly step = computed<Nullable<TournamentGuidedStep>>(() => {
    const tournament = this.tournament();
    return tournament
      ? tournamentGuidedStep(tournament.status, this.canFinish(), this.canGenerateNext())
      : null;
  });

  public readonly teamCount = computed(() => this.tournament()?.teams?.length ?? 0);
  public readonly isFull = computed(
    () => this.teamCount() >= registrationCapacity(this.tournament()),
  );
  public readonly registeredLabel = computed(() => {
    const tournament = this.tournament();
    return tournament ? registeredTeamsLabel(tournament) : '';
  });
  public readonly canImport = computed(() => canImportTeams(this.tournament()));
  /** Enough teams registered: the start becomes the main action. */
  public readonly teamsReady = computed(() => this.teamCount() >= MIN_TEAMS_TO_START);
  /** Why the start is refused even with enough teams (championship split), or null. */
  public readonly startBlocker = computed(() =>
    championshipStartBlocker(this.tournament() ?? null),
  );
  /** Why « Démarrer le tournoi » is greyed, or null when it can be pressed. */
  public readonly startWhy = computed<Nullable<string>>(() => {
    if (!this.teamsReady()) {
      const count = this.teamCount();
      const missing = MIN_TEAMS_TO_START - count;
      const registered =
        count > 1 ? `${count} équipes sont inscrites` : `${count} équipe est inscrite`;
      return `Pour l'instant, ${registered}. Il en manque au moins ${missing} pour pouvoir démarrer.`;
    }
    return this.startBlocker();
  });
  public readonly canStart = computed(() => !this.startWhy());

  public readonly settingsLabel = computed(() =>
    this.settingsReadOnly() ? 'Consulter les réglages' : 'Modifier les réglages du tournoi',
  );
  public readonly settingsIcon = computed(() => (this.settingsReadOnly() ? 'visibility' : 'tune'));

  public readonly currentRound = computed(() => {
    const next = this.nextRoundNumber();
    return next ? next - 1 : null;
  });
  public readonly cancelRoundLabel = computed(() =>
    `Annuler le round ${this.currentRound() ?? ''}`.trim(),
  );
  public readonly nextRoundLabel = computed(() => {
    const next = this.nextRoundNumber();
    if (!next) {
      return 'Lancer le round suivant';
    }
    const tournament = this.tournament();
    switch (tournament?.configuration.competitionMode) {
      case 'standard': {
        // The structured tournament names its rounds after the phase of its plan.
        const planned = tournament.plan?.rounds.find((round) => round.number === next);
        return (planned && plannedLaunchLabel(planned.label)) || `Lancer le round ${next}`;
      }
      case 'up_down':
      case 'championship':
      default:
        return `Lancer le round ${next}`;
    }
  });
  public readonly playTitle = computed(() => {
    const round = this.currentRound();
    const allEntered = this.unscoredCount() === 0;
    if (round) {
      return allEntered
        ? `Tous les scores du round ${round} sont saisis`
        : `Le round ${round} est en cours`;
    }
    return allEntered ? 'Tous les scores sont saisis' : 'Un round est en cours';
  });
  public readonly playSay = computed(() =>
    this.unscoredCount() === 0
      ? `Bravo, le round est terminé. Vous pouvez lancer le suivant : les nouveaux matchs seront affichés aux équipes.`
      : "Les équipes jouent leurs matchs. Saisissez chaque score dès qu'un match est terminé.",
  );
  public readonly playWhy = computed<Nullable<string>>(() => {
    const missing = this.unscoredCount();
    if (missing === 0) {
      return null;
    }
    const matches =
      missing > 1
        ? `${missing} matchs à saisir ou à valider`
        : `${missing} match à saisir ou à valider`;
    if (this.lastRoundInProgress()) {
      return `Il reste ${matches}. Quand tout est saisi et validé, vous pourrez terminer le tournoi.`;
    }
    return this.finishOfferedWithRound()
      ? `Il reste ${matches}. Quand tout est saisi et validé, vous pourrez lancer le round suivant ou terminer le tournoi.`
      : `Il reste ${matches}. Quand tout est saisi et validé, ce bouton devient doré.`;
  });

  /** Number of rounds of the tournament: the plan's for a structured one, the admin's for an up-down; null when open-ended. */
  private readonly roundLimit = computed<Nullable<number>>(() => {
    const tournament = this.tournament();
    if (tournament?.plan?.totalRounds) {
      return tournament.plan.totalRounds;
    }
    const configuration = tournament?.configuration;
    if (configuration?.competitionMode !== 'up_down') {
      return null;
    }
    return (configuration.competitionConfiguration as UpDownTournamentConfig).numberOfRound || null;
  });

  /**
   * Up-down without a round limit: the tournament ends when the admin decides, so « Terminer le
   * tournoi » is always a possible choice next to the next round (greyed until it can be pressed).
   */
  public readonly finishOfferedWithRound = computed(
    () =>
      this.step() === 'play' &&
      this.tournament()?.configuration.competitionMode === 'up_down' &&
      !this.roundLimit(),
  );

  /**
   * The last round of a limited up-down is being played: there is no next round to launch, only
   * « Terminer le tournoi », greyed until every score is entered.
   */
  public readonly lastRoundInProgress = computed(() => {
    const limit = this.roundLimit();
    const round = this.currentRound();
    return this.step() === 'play' && !!limit && !!round && round >= limit;
  });

  public readonly prepareSay = computed(() =>
    this.tournament()?.configuration.competitionMode === 'championship'
      ? `Inscrivez chaque équipe une par une. Un championnat se joue à ${CHAMPIONSHIP_TEAMS_PER_CLUB} équipes contre ${CHAMPIONSHIP_TEAMS_PER_CLUB}.`
      : `Inscrivez chaque équipe une par une, ou envoyez un fichier avec toutes les équipes d'un coup. Il en faut au moins ${MIN_TEAMS_TO_START} pour démarrer.`,
  );

  public readonly pdfNote = PDF_NOTE;
  public readonly minTeamsToStart = MIN_TEAMS_TO_START;
}
