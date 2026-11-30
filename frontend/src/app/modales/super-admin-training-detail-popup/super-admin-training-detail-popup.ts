import { DatePipe } from '@angular/common';
import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { Store } from '@ngrx/store';
import { StatusPill } from 'src/app/shared/status-pill/status-pill';
import {
  clearSuperAdminTrainingDetail,
  loadSuperAdminTrainingDetail,
} from 'src/app/store/superadmin-trainings/superadmin-trainings.actions';
import { selectSuperAdminTrainingDetail } from 'src/app/store/superadmin-trainings/superadmin-trainings.selectors';
import {
  TRAINING_SESSION_STATUS_LABELS,
  TRAINING_SESSION_STATUS_TONES,
} from 'src/app/utils/training-session-status.util';
import { Button } from '../../shared/button/button';
import { Icon } from 'src/app/shared/icon/icon';

export interface SuperAdminTrainingDetailData {
  id: string;
}

@Component({
  selector: 'app-super-admin-training-detail-popup',
  imports: [Button, Icon, DatePipe, StatusPill],
  templateUrl: './super-admin-training-detail-popup.html',
  styleUrl: './super-admin-training-detail-popup.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SuperAdminTrainingDetailPopupComponent implements OnInit, OnDestroy {
  private readonly store = inject(Store);
  readonly dialogRef = inject(DialogRef<void>);
  readonly data = inject<SuperAdminTrainingDetailData>(DIALOG_DATA);

  readonly detail = this.store.selectSignal(selectSuperAdminTrainingDetail);
  readonly sessionStatusLabels = TRAINING_SESSION_STATUS_LABELS;
  readonly sessionStatusTones = TRAINING_SESSION_STATUS_TONES;

  ngOnInit(): void {
    this.store.dispatch(loadSuperAdminTrainingDetail({ id: this.data.id }));
  }

  ngOnDestroy(): void {
    this.store.dispatch(clearSuperAdminTrainingDetail());
  }

  onClose(): void {
    this.dialogRef.close();
  }
}
