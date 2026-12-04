import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Nullable } from 'src/app/models/nullable.model';
import { Button } from 'src/app/shared/button/button';
import { Icon } from 'src/app/shared/icon/icon';
import { InlineNotice } from 'src/app/shared/inline-notice/inline-notice';
import { TrainingSessionStatus } from 'src/app/store/training/training.models';
import { TRAINING_SESSION_STATUS_LABELS } from 'src/app/utils/training-session-status.util';

/** Status a cancelled session goes back to: the one it had when it was cancelled. */
export type RestoredSessionStatus = Exclude<TrainingSessionStatus, 'CANCELLED'>;

export interface SuperAdminSessionRestoreData {
  sessionCode: string;
  /** Name of the training the session belongs to; null while it is not loaded. */
  trainingName: Nullable<string>;
  /** Date the session was played. */
  sessionDate: string;
  /**
   * Closing date of the row. Cancelling an open session sets it, so it is the cancellation date
   * when `targetStatus` is OPEN; a closed session keeps its own closing date when cancelled.
   */
  closedAt: string;
  targetStatus: RestoredSessionStatus;
}

/** What the date of the subtitle stands for, depending on the status the session goes back to. */
const DATE_LABELS: Record<RestoredSessionStatus, string> = {
  OPEN: 'annulée le',
  CLOSED: 'clôturée le',
};

/** What the restore does, depending on the status the session goes back to. */
const TARGET_EXPLANATIONS: Record<RestoredSessionStatus, string> = {
  OPEN:
    "La session était ouverte lors de son annulation : elle est rouverte, l'organisateur et les " +
    'joueurs peuvent reprendre la saisie.',
  CLOSED:
    'La session était clôturée lors de son annulation : elle revient clôturée, avec son origine ' +
    'de clôture d’avant.',
};

/** Confirms the restore of a cancelled session; closes with `true` when confirmed. */
@Component({
  selector: 'app-super-admin-session-restore-popup',
  imports: [Button, DatePipe, Icon, InlineNotice],
  templateUrl: './super-admin-session-restore-popup.html',
  styleUrl: './super-admin-session-restore-popup.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SuperAdminSessionRestorePopupComponent {
  private readonly dialogRef = inject<DialogRef<true>>(DialogRef);
  public readonly data = inject<SuperAdminSessionRestoreData>(DIALOG_DATA);

  private readonly targetLabel = TRAINING_SESSION_STATUS_LABELS[this.data.targetStatus];
  public readonly targetTitle = `→ ${this.targetLabel}`;
  public readonly targetExplanation = TARGET_EXPLANATIONS[this.data.targetStatus];
  public readonly reopens = this.data.targetStatus === 'OPEN';
  public readonly dateLabel = DATE_LABELS[this.data.targetStatus];
  public readonly confirmLabel = `Rétablir en « ${this.targetLabel} »`;

  onCancel(): void {
    this.dialogRef.close();
  }

  onConfirm(): void {
    this.dialogRef.close(true);
  }
}
