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
  selectTrainingClubViewErrorStatus,
  selectTrainingClubViewIsLoading,
} from 'src/app/store/training/training.selectors';

/** Why joining failed, as the popup words it. */
type JoinTrainingFailure = 'unknown-codes' | 'unreachable';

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
  /** Why the last attempt failed: wrong codes (404), or the server could not answer. */
  readonly failure = signal<JoinTrainingFailure | null>(null);
  // A club view or error left in the store by an earlier visit must not close or fail the popup.
  private hasSubmitted = false;

  readonly isCodeComplete = computed(() => this.memberCode().length === 4);
  readonly canJoin = computed(() => isValidCode(this.clubCode()) && this.isCodeComplete());

  // Selectors for the club view state
  private readonly clubView = this.store.selectSignal(selectTrainingClubView);
  private readonly clubViewError = this.store.selectSignal(selectTrainingClubViewError);
  private readonly clubViewErrorStatus = this.store.selectSignal(selectTrainingClubViewErrorStatus);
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
        // Only a 404 means wrong codes: a quota (429) or network failure must not blame them.
        this.failure.set(this.clubViewErrorStatus() === 404 ? 'unknown-codes' : 'unreachable');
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
      this.failure.set(null);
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
