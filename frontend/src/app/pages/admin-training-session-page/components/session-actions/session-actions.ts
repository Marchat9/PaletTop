import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  input,
  output,
  viewChild,
} from '@angular/core';
import { Nullable } from 'src/app/models/nullable.model';
import { Button } from 'src/app/shared/button/button';
import { GuidedStep } from 'src/app/shared/guided-step/guided-step';
import { Icon } from 'src/app/shared/icon/icon';
import { InlineNotice } from 'src/app/shared/inline-notice/inline-notice';
import { SessionGuidedStep } from 'src/app/utils/session-guided-step.util';

/** Time the page needs to finish drawing before the highlighted block is scrolled to. */
const SCROLL_SETTLE_MS = 600;

export const TEAMS_NOTE =
  'Les équipes fixes restent ensemble à chaque round. Vous pouvez en créer ou en défaire à tout moment, même en plein milieu de la séance.';

/**
 * The « Prochaine étape » card of the session admin: one big action for the current step
 * (welcome the players, launch, play, finish, over) and the other possible actions underneath.
 * It only shows what the page gives it and emits what the admin asks for.
 */
@Component({
  selector: 'app-session-actions',
  imports: [Button, Icon, InlineNotice, GuidedStep, NgTemplateOutlet],
  templateUrl: './session-actions.html',
  styleUrl: './session-actions.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SessionActions {
  constructor() {
    // The highlighted block may sit below the fold on a phone: bring it into view. The page is
    // still filling in when the block first shows (rounds, participants), which moves it: the
    // scroll waits for the layout to settle.
    effect((onCleanup) => {
      const target = this.closeTarget()?.nativeElement;
      if (!target) {
        return;
      }
      const timer = setTimeout(
        () => target.scrollIntoView({ behavior: 'smooth', block: 'center' }),
        SCROLL_SETTLE_MS,
      );
      onCleanup(() => clearTimeout(timer));
    });
  }

  public readonly step = input<Nullable<SessionGuidedStep>>(null);
  /** Players present in the session. */
  public readonly participantCount = input<number>(0);
  /** Number of the round « Lancer » would start. */
  public readonly nextRoundNumber = input<number>(1);
  public readonly canGenerateRound = input<boolean>(false);
  public readonly generateLoading = input<boolean>(false);
  /** Every match of the current round is validated: the session may close. */
  public readonly canCloseSession = input<boolean>(false);
  /** Why the next round is unavailable - written under the action rather than hidden. */
  public readonly generateBlockedReason = input<Nullable<string>>(null);
  /** The block calls for an action from the admin, not just for waiting. */
  public readonly generateBlockedIsAlert = input<boolean>(false);
  /** What the next round would give, as long as it is not blocked. */
  public readonly nextRoundPreview = input<Nullable<string>>(null);
  /** A round exists and the session is open: the latest one can be cancelled. */
  public readonly canCancelRound = input<boolean>(false);
  public readonly cancelLoading = input<boolean>(false);
  public readonly closeLoading = input<boolean>(false);
  /** Closing refused by the server (a round not finished yet): shown under the footer. */
  public readonly closeError = input<Nullable<string>>(null);
  /** The group admin also plays and is checked in to this session. */
  public readonly adminIsParticipant = input<boolean>(false);
  /** No round generated yet, or the admin's match of this round is validated: nothing to play. */
  public readonly playMyMatchesDisabled = input<boolean>(false);
  /**
   * The admin came from « Clôturer la séance » of the club page: the closing button is shown and
   * highlighted whatever the step, with a message saying whether it can be pressed.
   */
  public readonly highlightClose = input<boolean>(false);

  private readonly closeTarget = viewChild<ElementRef<HTMLElement>>('closeTarget');

  public readonly openCheckin = output<void>();
  public readonly generateRound = output<void>();
  public readonly cancelRound = output<void>();
  public readonly closeSession = output<void>();
  public readonly playMyMatches = output<void>();
  public readonly removePlayer = output<void>();
  public readonly manageTeams = output<void>();
  public readonly showSessionRanking = output<void>();
  public readonly showClubRanking = output<void>();
  public readonly backToTraining = output<void>();

  public readonly teamsNote = TEAMS_NOTE;

  /** « Jouer mes matchs » stays clickable for an admin who does not play: a popup explains. */
  public readonly playDisabled = computed(
    () => this.adminIsParticipant() && this.playMyMatchesDisabled(),
  );
  public readonly nextRoundLabel = computed(() => `Lancer le round ${this.nextRoundNumber()}`);
  public readonly currentRound = computed(() => Math.max(this.nextRoundNumber() - 1, 1));
  public readonly cancelRoundLabel = computed(() => `Annuler le round ${this.currentRound()}`);

  public readonly launchTitle = computed(() => {
    const count = this.participantCount();
    const registered = count > 1 ? `${count} joueurs sont inscrits` : `${count} joueur est inscrit`;
    return this.canGenerateRound() ? `${registered} : lancez le round 1` : registered;
  });
  public readonly launchSay = computed(
    () =>
      this.nextRoundPreview() ??
      'Les matchs seront tirés au sort automatiquement. Les joueurs verront le leur sur leur téléphone.',
  );
  public readonly finishSay = computed(() =>
    this.canGenerateRound()
      ? `Vous pouvez lancer le round ${this.nextRoundNumber()}, ou clôturer la séance.`
      : 'Vous pouvez clôturer la séance.',
  );
  /** Where the closing already is the main action, or the session is over: no second button. */
  public readonly showCloseButton = computed(
    () => this.step() !== 'done' && !(this.step() === 'finish' && !this.canGenerateRound()),
  );
  public readonly closeMessage = computed(() => {
    if (this.step() === 'done') {
      return 'Cette séance est déjà terminée.';
    }
    if (this.canCloseSession() && (this.step() === 'welcome' || this.step() === 'launch')) {
      return "Aucun round n'a été joué : vous pouvez clôturer la séance, mais son classement restera vide.";
    }
    if (this.canCloseSession()) {
      return 'Tous les matchs sont joués : vous pouvez clôturer la séance.';
    }
    return 'Pas encore possible : il reste des matchs à jouer. Saisissez leur score (ou annulez le round), puis clôturez la séance.';
  });
  public readonly closeMessageIcon = computed(() =>
    this.step() === 'done' || this.canCloseSession() ? 'check_circle' : 'info',
  );
  public readonly footerHint = computed(() =>
    this.canCloseSession()
      ? 'Clôturez la séance quand tout le monde a fini de jouer.'
      : 'Vous pourrez clôturer la séance quand tous les matchs du round seront validés.',
  );
}
