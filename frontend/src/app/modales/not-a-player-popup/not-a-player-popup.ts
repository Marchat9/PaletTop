import { Dialog, DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Overlay } from '@angular/cdk/overlay';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Button } from 'src/app/shared/button/button';
import { Icon } from 'src/app/shared/icon/icon';

export type NotAPlayerChoice = 'register';

export interface NotAPlayerPopupData {
  /** The admin has an identity to be checked in with; without it, the popup only explains. */
  canRegister: boolean;
  /** Narrow screen: a bottom sheet instead of a centred dialog. */
  mobile: boolean;
}

/** Opens the explanation; it closes with « register » when the admin asks to be checked in. */
export function openNotAPlayerPopup(
  dialog: Dialog,
  overlay: Overlay,
  data: NotAPlayerPopupData,
): DialogRef<NotAPlayerChoice | undefined> {
  return dialog.open<NotAPlayerChoice | undefined, NotAPlayerPopupData>(NotAPlayerPopup, {
    data,
    ...(data.mobile
      ? {
          positionStrategy: overlay.position().global().bottom('0').width('100%'),
          panelClass: 'popup-sheet-panel',
        }
      : { panelClass: 'dialog-panel' }),
    backdropClass: 'dialog-backdrop-light',
    disableClose: false,
  });
}

/** « Jouer mes matchs » of an admin who is not registered as a player of the session. */
@Component({
  selector: 'app-not-a-player-popup',
  imports: [Button, Icon],
  templateUrl: './not-a-player-popup.html',
  styleUrl: './not-a-player-popup.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotAPlayerPopup {
  private readonly dialogRef = inject(DialogRef<NotAPlayerChoice | undefined>);
  protected readonly data = inject<NotAPlayerPopupData>(DIALOG_DATA);

  protected register(): void {
    this.dialogRef.close('register');
  }

  protected close(): void {
    this.dialogRef.close(undefined);
  }
}
