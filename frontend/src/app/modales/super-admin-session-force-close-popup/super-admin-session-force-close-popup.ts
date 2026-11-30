import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Nullable } from 'src/app/models/nullable.model';
import { Button } from 'src/app/shared/button/button';
import { Icon } from 'src/app/shared/icon/icon';
import { InlineNotice } from 'src/app/shared/inline-notice/inline-notice';
import {
  InputCardRadio,
  InputCardRadioOption,
} from 'src/app/shared/input-card-radio/input-card-radio';
import { PendingMatchesStrategy } from 'src/app/store/training/training.models';

export interface SuperAdminSessionForceCloseData {
  sessionCode: string;
  /** What is left to play or validate in the current round, already worded. */
  pendingSummary: string;
  /** Number of the current round, when the open session's detail is loaded. */
  roundNumber: Nullable<number>;
}

const KEEP_SCORED_OPTION: InputCardRadioOption<PendingMatchesStrategy> = {
  value: 'KEEP_SCORED',
  label: 'Garder les scores saisis, retirer les matchs sans score',
  description: 'Les scores saisis sont comptés ; les matchs sans score disparaissent.',
};

/** Dropping the current round: named after it when known (« Retirer toute la manche 3 »). */
function dropRoundOption(
  roundNumber: Nullable<number>,
): InputCardRadioOption<PendingMatchesStrategy> {
  if (!roundNumber) {
    return {
      value: 'DROP_ROUND',
      label: 'Retirer toute la manche en cours',
      description: 'Seules les manches précédentes comptent dans le classement.',
    };
  }
  let description: string;
  if (roundNumber === 1) {
    description = 'Aucune manche ne compte dans le classement.';
  } else if (roundNumber === 2) {
    description = 'Seule la manche 1 compte dans le classement.';
  } else {
    description = `Seules les manches 1 à ${roundNumber - 1} comptent dans le classement.`;
  }
  return { value: 'DROP_ROUND', label: `Retirer toute la manche ${roundNumber}`, description };
}

/** Asks what to do of the unvalidated matches; closes with the strategy chosen. */
@Component({
  selector: 'app-super-admin-session-force-close-popup',
  imports: [Button, Icon, InlineNotice, InputCardRadio],
  templateUrl: './super-admin-session-force-close-popup.html',
  styleUrl: './super-admin-session-force-close-popup.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SuperAdminSessionForceClosePopupComponent {
  private readonly dialogRef = inject<DialogRef<PendingMatchesStrategy>>(DialogRef);
  public readonly data = inject<SuperAdminSessionForceCloseData>(DIALOG_DATA);

  public readonly strategyOptions: InputCardRadioOption<PendingMatchesStrategy>[] = [
    KEEP_SCORED_OPTION,
    dropRoundOption(this.data.roundNumber),
  ];
  public readonly strategy = signal<PendingMatchesStrategy>('KEEP_SCORED');

  onStrategyChange(strategy: PendingMatchesStrategy): void {
    this.strategy.set(strategy);
  }

  onCancel(): void {
    this.dialogRef.close();
  }

  onConfirm(): void {
    this.dialogRef.close(this.strategy());
  }
}
