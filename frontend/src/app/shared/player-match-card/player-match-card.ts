import { TeamNumberBadge } from 'src/app/shared/team-number-badge/team-number-badge';
import { TeamPlayers } from 'src/app/shared/team-players/team-players';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { Nullable } from 'src/app/models/nullable.model';
import {
  PlayerByeCopy,
  PlayerMatchEmptyTone,
  PlayerMatchView,
  PlayerValidatedCopy,
  PlayerValidationCopy,
} from 'src/app/models/player-match-view.model';
import { Button } from '../button/button';
import { Icon } from '../icon/icon';
import { InputText } from '../input-text/input-text';
import { MatchStatusComponent } from '../match-status/match-status';
import { matchStatusTone } from '../status-pill/match-status-tone';
import { StatusPill } from '../status-pill/status-pill';
import { MatchTimerComponent } from '../match-timer/match-timer';
import { ScoreNumber } from '../score-number/score-number';

const DEFAULT_BYE_COPY: PlayerByeCopy = {
  title: 'Exempté',
  message: 'Vous ne jouez pas ce round.',
};

const DEFAULT_VALIDATION_COPY: PlayerValidationCopy = {
  hint: 'Pour valider le score, demandez son code à votre adversaire.',
  placeholder: 'Code adverse',
};

@Component({
  selector: 'app-player-match-card',
  imports: [
    TeamNumberBadge,
    TeamPlayers,
    Button,
    ScoreNumber,
    InputText,
    MatchTimerComponent,
    Icon,
    MatchStatusComponent,
    StatusPill,
  ],
  templateUrl: './player-match-card.html',
  styleUrl: './player-match-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlayerMatchCard {
  // ======= Input / Output =======
  public readonly match = input<Nullable<PlayerMatchView>>(null);
  public readonly pointsPerGame = input<number>(13);
  public readonly byeCopy = input<PlayerByeCopy>(DEFAULT_BYE_COPY);
  public readonly validationCopy = input<PlayerValidationCopy>(DEFAULT_VALIDATION_COPY);

  /**
   * When given, a validated match is folded into a result and a wait message, so that it no longer
   * looks like a match in progress. Without it, the score table stays.
   */
  public readonly validatedCopy = input<Nullable<PlayerValidatedCopy>>(null);

  public readonly scoringLocked = input<boolean>(false);
  /**
   * Look of the box shown when there is no match: neutral by default, festive for the end of an
   * event. The page does not put a class on a box it does not render.
   */
  public readonly emptyTone = input<PlayerMatchEmptyTone>('neutral');

  public readonly startError = input<Nullable<string>>(null);
  public readonly scoreError = input<Nullable<string>>(null);
  public readonly validateError = input<Nullable<string>>(null);
  public readonly startLoading = input<boolean>(false);
  public readonly validateLoading = input<boolean>(false);
  /**
   * The match is being reloaded after a possible missed update (back from the background,
   * reconnection): the score shown may be stale, so it cannot be edited until then.
   */
  public readonly syncing = input<boolean>(false);

  public readonly startMatch = output<void>();
  public readonly scoreChange = output<{ myScore: number; opponentScore: number }>();
  public readonly validateMatch = output<string>();
  // ==============================

  // Local scores: the entry must stay smooth without waiting for the server round trip.
  protected readonly localMyScore = signal(0);
  protected readonly localOpponentScore = signal(0);
  protected readonly opponentCode = signal('');

  protected readonly statusTone = matchStatusTone;
  protected readonly isPending = computed(() => this.match()?.status === 'PENDING');
  protected readonly isValidated = computed(() => this.match()?.status === 'VALIDATED');
  protected readonly foldedCopy = computed(() => {
    const match = this.match();
    return match && !match.isBye && this.isValidated() ? this.validatedCopy() : null;
  });
  protected readonly resultLabel = computed(() => {
    const match = this.match();
    if (!match || match.myScore === match.opponentScore) {
      return 'Score validé';
    }
    return `Score validé · ${match.myScore > match.opponentScore ? 'Victoire' : 'Défaite'}`;
  });
  // Validation opens once the server has the final score (status ENDED): opened from the local
  // score, it was sent before the last point was saved and refused with "match not finished".
  protected readonly isEnded = computed(() => this.match()?.status === 'ENDED');
  /**
   * The target score is reached on screen but not yet saved by the server. A failed save is not
   * "saving": its error is shown instead, and the player types the point again.
   */
  protected readonly isSavingFinalScore = computed(() => {
    const match = this.match();
    if (!match || match.status !== 'ONGOING' || this.scoreError()) {
      return false;
    }
    const max = this.pointsPerGame();
    return this.localMyScore() >= max || this.localOpponentScore() >= max;
  });

  constructor() {
    effect(() => {
      const match = this.match();
      if (!match) {
        return;
      }
      this.localMyScore.set(match.myScore);
      this.localOpponentScore.set(match.opponentScore);
    });

    // A new match starts over with an empty code field.
    effect(() => {
      this.match()?.id;
      untracked(() => this.opponentCode.set(''));
    });
  }

  protected onMyScoreChange(value: number): void {
    this.localMyScore.set(value);
    this.emitScore();
  }

  protected onOpponentScoreChange(value: number): void {
    this.localOpponentScore.set(value);
    this.emitScore();
  }

  protected onValidate(): void {
    // Guarded because the Enter key reaches here directly, bypassing the button's disabled state.
    if (this.opponentCode().length < 4 || this.validateLoading()) {
      return;
    }
    this.validateMatch.emit(this.opponentCode());
  }

  private emitScore(): void {
    this.scoreChange.emit({
      myScore: this.localMyScore(),
      opponentScore: this.localOpponentScore(),
    });
  }
}
