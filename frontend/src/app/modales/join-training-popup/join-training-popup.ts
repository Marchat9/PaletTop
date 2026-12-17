import { isValidCode, normalizeCode } from 'src/app/utils/code-format.util';
import { DialogRef } from '@angular/cdk/dialog';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { Store } from '@ngrx/store';
import { Button } from 'src/app/shared/button/button';
import { CodeNumberInputComponent } from 'src/app/shared/code-number-input/code-number-input';
import { Icon } from 'src/app/shared/icon/icon';
import { InputText } from 'src/app/shared/input-text/input-text';
import { loadTrainingClubView, resetTraining } from 'src/app/store/training/training.actions';
import {
  selectSavedTrainingClubAccess,
  selectTrainingClubView,
  selectTrainingClubViewError,
  selectTrainingClubViewIsLoading,
} from 'src/app/store/training/training.selectors';

@Component({
  selector: 'app-join-training-popup',
  imports: [Button, CodeNumberInputComponent, Icon, InputText],
  templateUrl: './join-training-popup.html',
  styleUrl: './join-training-popup.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class JoinTrainingPopup {
  private readonly store = inject(Store);
  private readonly dialogRef = inject(DialogRef<{ clubCode: string; memberCode: string }>);

  // Codes used last on this device: prefilled so the player only has to confirm.
  private readonly savedAccess = this.store.selectSignal(selectSavedTrainingClubAccess)();
  readonly initialClubCode = this.savedAccess?.clubCode ?? '';
  readonly initialMemberCode = this.savedAccess?.memberCode ?? '';

  readonly clubCode = signal(this.initialClubCode);
  private readonly memberCode = signal(this.initialMemberCode);
  readonly isUnknownClub = signal(false);
  // A club view or error left in the store by an earlier visit must not close or fail the popup.
  private hasSubmitted = false;

  readonly isCodeComplete = computed(() => this.memberCode().length === 4);
  readonly canJoin = computed(() => isValidCode(this.clubCode()) && this.isCodeComplete());

  // Selectors for the club view state
  private readonly clubView = this.store.selectSignal(selectTrainingClubView);
  private readonly clubViewError = this.store.selectSignal(selectTrainingClubViewError);
  readonly clubViewLoading = this.store.selectSignal(selectTrainingClubViewIsLoading);

  constructor() {
    this.store.dispatch(resetTraining());

    effect(() => {
      const isLoading = this.clubViewLoading();
      const view = this.clubView();
      const error = this.clubViewError();
      if (!this.hasSubmitted) {
        return;
      }

      // The club and player codes match a member
      if (!isLoading && view && !error) {
        this.dialogRef.close({
          clubCode: normalizeCode(this.clubCode()),
          memberCode: this.memberCode(),
        });
      } else if (!isLoading && error) {
        this.isUnknownClub.set(true);
      }
    });
  }

  onClubCodeChange(code: string): void {
    this.clubCode.set(code);
  }

  onCodeChange(code: string): void {
    this.memberCode.set(code);
  }

  onCancel(): void {
    this.dialogRef.close();
  }

  onJoin(): void {
    if (this.canJoin()) {
      this.isUnknownClub.set(false);
      this.hasSubmitted = true;
      this.store.dispatch(
        loadTrainingClubView({
          clubCode: normalizeCode(this.clubCode()),
          memberCode: this.memberCode(),
        }),
      );
    }
  }
}
