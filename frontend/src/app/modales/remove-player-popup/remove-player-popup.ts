import { Dialog, DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Overlay } from '@angular/cdk/overlay';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Button } from 'src/app/shared/button/button';
import { Icon } from 'src/app/shared/icon/icon';
import { TrainingParticipantAdminDto } from 'src/app/store/training/training.models';

/** A player of the list, with whether the server would refuse to remove them. */
export interface RemovePlayerRow {
  participant: TrainingParticipantAdminDto;
  locked: boolean;
}

export interface RemovePlayerPopupData {
  /** The players present in the session. */
  participants: TrainingParticipantAdminDto[];
  /** Players of an active fixed team: the server refuses them until the team is dissolved. */
  lockedIds?: string[];
  /** Narrow screen: a bottom sheet instead of a centred dialog. */
  mobile: boolean;
}

/** Opens the list of players to remove; it closes with the chosen player, or nothing. */
export function openRemovePlayerPopup(
  dialog: Dialog,
  overlay: Overlay,
  data: RemovePlayerPopupData,
): DialogRef<TrainingParticipantAdminDto | undefined> {
  return dialog.open<TrainingParticipantAdminDto | undefined, RemovePlayerPopupData>(
    RemovePlayerPopup,
    {
      data,
      ...(data.mobile
        ? {
            positionStrategy: overlay.position().global().bottom('0').width('100%'),
            panelClass: 'popup-sheet-panel',
          }
        : { panelClass: 'dialog-panel' }),
      backdropClass: 'dialog-backdrop-light',
      disableClose: false,
    },
  );
}

/** « Quel joueur retirer ? »: one « Retirer » button per present player. */
@Component({
  selector: 'app-remove-player-popup',
  imports: [Button, Icon],
  templateUrl: './remove-player-popup.html',
  styleUrl: './remove-player-popup.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RemovePlayerPopup {
  private readonly dialogRef = inject(DialogRef<TrainingParticipantAdminDto | undefined>);
  protected readonly data = inject<RemovePlayerPopupData>(DIALOG_DATA);

  protected readonly rows: RemovePlayerRow[] = this.data.participants.map((participant) => ({
    participant,
    locked: !!this.data.lockedIds?.includes(participant.id),
  }));

  protected choose(participant: TrainingParticipantAdminDto): void {
    this.dialogRef.close(participant);
  }

  protected close(): void {
    this.dialogRef.close(undefined);
  }
}
