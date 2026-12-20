import { isValidCode, normalizeCode, SESSION_CODE_LENGTH } from 'src/app/utils/code-format.util';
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
import { DetailTab, DetailTabsComponent } from 'src/app/shared/detail-tabs/detail-tabs';
import { Icon } from 'src/app/shared/icon/icon';
import { InputText } from 'src/app/shared/input-text/input-text';
import {
  removeLocalStorageData,
  updateLocalStorageData,
} from 'src/app/store/app-config/app-config.actions';
import {
  STORAGE_TRAINING_GUEST_CODE_KEY,
  STORAGE_TRAINING_GUEST_SESSION_CODE_KEY,
} from 'src/app/store/app-config/app-config.effects';
import {
  forgetTrainingGuestAccess,
  loadTrainingClubView,
  loadTrainingParticipantCurrentMatch,
  resetTraining,
} from 'src/app/store/training/training.actions';
import {
  selectCurrentTrainingParticipantInformations,
  selectSavedTrainingClubAccess,
  selectSavedTrainingGuestAccess,
  selectTrainingClubView,
  selectTrainingClubViewError,
  selectTrainingClubViewErrorStatus,
  selectTrainingClubViewIsLoading,
  selectTrainingParticipantCurrentMatch,
  selectTrainingParticipantCurrentMatchError,
  selectTrainingParticipantCurrentMatchIsLoading,
} from 'src/app/store/training/training.selectors';

/** Why joining failed, as the popup words it. */
type JoinTrainingFailure = 'unknown-codes' | 'unreachable';

/** How the player signs in: with their club codes, or with the codes of one session (a guest). */
type JoinTrainingMode = 'member' | 'guest';

/** A club member signed in: they land on their club page. */
export interface JoinTrainingMemberResult {
  clubCode: string;
  memberCode: string;
}

/** A guest signed in: they land directly in the session. */
export interface JoinTrainingGuestResult {
  sessionCode: string;
  participantCode: string;
}

export type JoinTrainingResult = JoinTrainingMemberResult | JoinTrainingGuestResult;

const MODE_TABS: DetailTab[] = [
  { id: 'member', label: 'Membre' },
  { id: 'guest', label: 'Invité' },
];

@Component({
  selector: 'app-join-training-popup',
  imports: [Button, CodeNumberInputComponent, DetailTabsComponent, Icon, InputText],
  templateUrl: './join-training-popup.html',
  styleUrl: './join-training-popup.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class JoinTrainingPopup {
  private readonly store = inject(Store);
  private readonly dialogRef = inject(DialogRef<JoinTrainingResult>);

  readonly modeTabs = MODE_TABS;
  readonly mode = signal<JoinTrainingMode>('member');
  readonly sessionCodeLength = SESSION_CODE_LENGTH;

  // Codes used last on this device: prefilled so the player only has to confirm.
  private readonly savedAccess = this.store.selectSignal(selectSavedTrainingClubAccess)();
  readonly initialClubCode = this.savedAccess?.clubCode ?? '';
  readonly initialMemberCode = this.savedAccess?.memberCode ?? '';
  // Same for a guest: the codes of the last session joined, still valid until it is closed.
  private readonly savedGuestAccess = this.store.selectSignal(selectSavedTrainingGuestAccess)();

  readonly clubCode = signal(this.initialClubCode);
  private readonly memberCode = signal(this.initialMemberCode);
  /** Also what the digit fields start from, so that a tab switch does not wipe what was typed. */
  readonly sessionCode = signal(this.savedGuestAccess?.sessionCode ?? '');
  readonly guestCode = signal(this.savedGuestAccess?.participantCode ?? '');
  /** Why the last attempt failed: wrong codes (404), or the server could not answer. */
  readonly failure = signal<JoinTrainingFailure | null>(null);
  /** The guest codes were refused: the server does not say which of the two is wrong. */
  readonly guestFailure = signal(false);
  // A club view or error left in the store by an earlier visit must not close or fail the popup.
  private hasSubmitted = false;
  private readonly requestedGuest = signal<JoinTrainingGuestResult | null>(null);

  readonly isCodeComplete = computed(() => this.memberCode().length === 4);
  readonly canJoin = computed(() => isValidCode(this.clubCode()) && this.isCodeComplete());
  readonly canJoinAsGuest = computed(
    () => this.sessionCode().length === SESSION_CODE_LENGTH && this.guestCode().length === 4,
  );

  // Selectors for the club view state
  private readonly clubView = this.store.selectSignal(selectTrainingClubView);
  private readonly clubViewError = this.store.selectSignal(selectTrainingClubViewError);
  private readonly clubViewErrorStatus = this.store.selectSignal(selectTrainingClubViewErrorStatus);
  readonly clubViewLoading = this.store.selectSignal(selectTrainingClubViewIsLoading);

  // Selectors for the guest check: the current match of the participant answers to both codes.
  private readonly guestMatch = this.store.selectSignal(selectTrainingParticipantCurrentMatch);
  private readonly guestError = this.store.selectSignal(selectTrainingParticipantCurrentMatchError);
  readonly guestLoading = this.store.selectSignal(selectTrainingParticipantCurrentMatchIsLoading);
  private readonly guestInformations = this.store.selectSignal(
    selectCurrentTrainingParticipantInformations,
  );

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
        this.closeWith({
          clubCode: normalizeCode(this.clubCode()),
          memberCode: this.memberCode(),
        });
      } else if (!isLoading && error) {
        // Only a 404 means wrong codes: a quota (429) or network failure must not blame them.
        this.failure.set(this.clubViewErrorStatus() === 404 ? 'unknown-codes' : 'unreachable');
      }
    });

    effect(() => {
      const requested = this.requestedGuest();
      if (!requested || this.guestLoading()) {
        return;
      }
      const saved = this.guestInformations();
      if (this.guestError()) {
        this.guestFailure.set(true);
        this.forgetRefusedGuestAccess(requested);
      } else if (
        this.guestMatch() &&
        saved?.sessionCode === requested.sessionCode &&
        saved.participantCode === requested.participantCode
      ) {
        this.rememberGuestAccess(requested);
        this.closeWith(requested);
      }
    });
  }

  /**
   * Closing destroys the popup's view. Done inside an effect, Angular goes on running the effects of
   * that view and fails with « view[EFFECTS] is not iterable »: the close waits for the effect to end.
   */
  private closeWith(result: JoinTrainingResult): void {
    queueMicrotask(() => this.dialogRef.close(result));
  }

  onModeChange(mode: string): void {
    this.mode.set(mode === 'guest' ? 'guest' : 'member');
  }

  onClubCodeChange(code: string): void {
    this.clubCode.set(code);
  }

  onCodeChange(code: string): void {
    this.memberCode.set(code);
  }

  onSessionCodeChange(code: string): void {
    this.sessionCode.set(code);
    this.guestFailure.set(false);
  }

  onGuestCodeChange(code: string): void {
    this.guestCode.set(code);
    this.guestFailure.set(false);
  }

  onCancel(): void {
    this.dialogRef.close();
  }

  onJoin(): void {
    if (this.mode() === 'guest') {
      this.joinAsGuest();
      return;
    }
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

  /** Kept on this device: the next sign-in finds the two codes already typed. */
  private rememberGuestAccess({ sessionCode, participantCode }: JoinTrainingGuestResult): void {
    // One action that both writes the storage and updates the store: coming back to the popup
    // without reloading the page must offer the codes too.
    this.store.dispatch(
      updateLocalStorageData({
        data: {
          [STORAGE_TRAINING_GUEST_SESSION_CODE_KEY]: sessionCode,
          [STORAGE_TRAINING_GUEST_CODE_KEY]: participantCode,
        },
      }),
    );
  }

  /** The saved codes themselves were refused (session closed, guest removed): stop offering them. */
  private forgetRefusedGuestAccess({
    sessionCode,
    participantCode,
  }: JoinTrainingGuestResult): void {
    const saved = this.savedGuestAccess;
    if (saved?.sessionCode !== sessionCode || saved.participantCode !== participantCode) {
      return;
    }
    this.store.dispatch(forgetTrainingGuestAccess());
    this.store.dispatch(removeLocalStorageData({ key: STORAGE_TRAINING_GUEST_SESSION_CODE_KEY }));
    this.store.dispatch(removeLocalStorageData({ key: STORAGE_TRAINING_GUEST_CODE_KEY }));
  }

  private joinAsGuest(): void {
    if (!this.canJoinAsGuest()) {
      return;
    }
    const sessionCode = this.sessionCode();
    const participantCode = this.guestCode();
    this.guestFailure.set(false);
    this.requestedGuest.set({ sessionCode, participantCode });
    this.store.dispatch(loadTrainingParticipantCurrentMatch({ sessionCode, participantCode }));
  }
}
