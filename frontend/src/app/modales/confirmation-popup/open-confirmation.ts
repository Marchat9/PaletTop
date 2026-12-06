import { Dialog, DialogRef } from '@angular/cdk/dialog';
import { Overlay } from '@angular/cdk/overlay';
import { ConfirmationData, ConfirmationPopupComponent } from './confirmation-popup';

/**
 * Opens a confirmation: a centred dialog on desktop, a bottom sheet (with its handle) on a narrow
 * screen. It closes with true once the admin confirmed.
 */
export function openConfirmation(
  dialog: Dialog,
  overlay: Overlay,
  data: ConfirmationData,
  mobile: boolean,
): DialogRef<boolean | undefined> {
  return dialog.open<boolean | undefined, ConfirmationData>(ConfirmationPopupComponent, {
    data: { ...data, mobile },
    ...(mobile
      ? {
          positionStrategy: overlay.position().global().bottom('0').width('100%'),
          panelClass: 'popup-sheet-panel',
        }
      : { panelClass: 'dialog-panel' }),
    backdropClass: 'dialog-backdrop-light',
    disableClose: false,
  });
}
