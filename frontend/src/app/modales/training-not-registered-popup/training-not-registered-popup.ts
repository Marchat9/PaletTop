import { Dialog, DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Button } from 'src/app/shared/button/button';
import { Icon } from 'src/app/shared/icon/icon';

export interface TrainingNotRegisteredPopupData {
  sessionLabel: string;
}

/** Opens the explanation shown to a player who tries to join an open session they are not in. */
export function openTrainingNotRegisteredPopup(
  dialog: Dialog,
  data: TrainingNotRegisteredPopupData,
): DialogRef<void> {
  return dialog.open<void, TrainingNotRegisteredPopupData>(TrainingNotRegisteredPopup, {
    data,
    panelClass: 'dialog-panel',
    backdropClass: 'dialog-backdrop-light',
  });
}

/** « Tu n'es pas inscrit »: the player asks the organizer to register them in the session. */
@Component({
  selector: 'app-training-not-registered-popup',
  imports: [Button, Icon],
  templateUrl: './training-not-registered-popup.html',
  styleUrl: './training-not-registered-popup.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TrainingNotRegisteredPopup {
  private readonly dialogRef = inject(DialogRef<void>);
  protected readonly data = inject<TrainingNotRegisteredPopupData>(DIALOG_DATA);

  protected close(): void {
    this.dialogRef.close();
  }
}
