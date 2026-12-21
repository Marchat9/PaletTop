import { DialogModule, DialogRef } from '@angular/cdk/dialog';
import { TestBed } from '@angular/core/testing';
import { MockStore, provideMockStore } from '@ngrx/store/testing';
import { describe, expect, it, vi } from 'vitest';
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
} from 'src/app/store/training/training.actions';
import {
  TrainingClubViewDto,
  TrainingCurrentMatchDto,
} from 'src/app/store/training/training.models';
import {
  selectCurrentTrainingParticipantInformations,
  selectSavedTrainingClubAccess,
  selectSavedTrainingGuestAccess,
  selectTrainingParticipantCurrentMatch,
  selectTrainingParticipantCurrentMatchError,
  selectTrainingParticipantCurrentMatchIsLoading,
  selectTrainingClubView,
  selectTrainingClubViewError,
  selectTrainingClubViewErrorStatus,
  selectTrainingClubViewIsLoading,
} from 'src/app/store/training/training.selectors';
import { JoinTrainingPopup } from './join-training-popup';

interface GuestAccess {
  sessionCode: string;
  participantCode: string;
}

interface SavedAccess {
  clubCode: string;
  memberCode: string;
}

function setup(
  saved: SavedAccess | null = null,
  leftoverView: TrainingClubViewDto | null = null,
  savedGuest: GuestAccess | null = null,
) {
  const dialogRef = { close: vi.fn() } as unknown as DialogRef;

  TestBed.configureTestingModule({
    imports: [DialogModule, JoinTrainingPopup],
    providers: [
      { provide: DialogRef, useValue: dialogRef },
      provideMockStore({
        selectors: [
          { selector: selectTrainingClubView, value: leftoverView },
          { selector: selectTrainingClubViewError, value: null },
          { selector: selectTrainingClubViewErrorStatus, value: null },
          { selector: selectTrainingClubViewIsLoading, value: false },
          { selector: selectSavedTrainingClubAccess, value: saved },
          { selector: selectSavedTrainingGuestAccess, value: savedGuest },
          { selector: selectTrainingParticipantCurrentMatch, value: null },
          { selector: selectTrainingParticipantCurrentMatchError, value: null },
          { selector: selectTrainingParticipantCurrentMatchIsLoading, value: false },
          { selector: selectCurrentTrainingParticipantInformations, value: null },
        ],
      }),
    ],
  });

  const fixture = TestBed.createComponent(JoinTrainingPopup);
  const store = TestBed.inject(MockStore);
  fixture.detectChanges();

  return { fixture, store, dialogRef };
}

describe('JoinTrainingPopup', () => {
  it('prefills the club and player codes saved on this device', () => {
    const { fixture, store } = setup({ clubCode: 'PALET-LYON', memberCode: '6195' });
    const dispatchSpy = vi.spyOn(store, 'dispatch');

    const clubInput = fixture.nativeElement.querySelector('input.input-text') as HTMLInputElement;
    expect(clubInput.value).toBe('PALET-LYON');
    const digits = Array.from(
      fixture.nativeElement.querySelectorAll('input.code-input') as NodeListOf<HTMLInputElement>,
    ).map((input) => input.value);
    expect(digits).toEqual(['6', '1', '9', '5']);

    fixture.componentInstance.onJoin();
    expect(dispatchSpy).toHaveBeenCalledWith(
      loadTrainingClubView({ clubCode: 'PALET-LYON', memberCode: '6195' }),
    );
  });

  it('dispatches loadTrainingClubView with the normalised club code on join', () => {
    const { fixture, store } = setup();
    const dispatchSpy = vi.spyOn(store, 'dispatch');

    fixture.componentInstance.onClubCodeChange('  palet-lyon ');
    fixture.componentInstance.onCodeChange('5678');
    fixture.componentInstance.onJoin();

    expect(dispatchSpy).toHaveBeenCalledWith(
      loadTrainingClubView({ clubCode: 'PALET-LYON', memberCode: '5678' }),
    );
  });

  it('does not dispatch when the player code is incomplete', () => {
    const { fixture, store } = setup();
    const dispatchSpy = vi.spyOn(store, 'dispatch');

    fixture.componentInstance.onClubCodeChange('PALET-LYON');
    fixture.componentInstance.onCodeChange('12');
    fixture.componentInstance.onJoin();

    expect(fixture.componentInstance.canJoin()).toBe(false);
    expect(dispatchSpy).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: loadTrainingClubView.type }),
    );
  });

  it('does not dispatch when the club code is invalid', () => {
    const { fixture, store } = setup();
    const dispatchSpy = vi.spyOn(store, 'dispatch');

    fixture.componentInstance.onClubCodeChange('PALET/LYON');
    fixture.componentInstance.onCodeChange('1234');
    fixture.componentInstance.onJoin();

    expect(fixture.componentInstance.canJoin()).toBe(false);
    expect(dispatchSpy).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: loadTrainingClubView.type }),
    );
  });

  it('closes with the normalised club code and the player code once the club view loads', async () => {
    const { fixture, store, dialogRef } = setup();
    fixture.componentInstance.onClubCodeChange(' palet-lyon ');
    fixture.componentInstance.onCodeChange('6195');
    fixture.componentInstance.onJoin();

    store.overrideSelector(selectTrainingClubView, {
      clubName: 'Palet Lyon',
    } as TrainingClubViewDto);
    store.refreshState();
    fixture.detectChanges();
    await Promise.resolve();

    expect(dialogRef.close).toHaveBeenCalledWith({ clubCode: 'PALET-LYON', memberCode: '6195' });
  });

  it('does not close on a club view left in the store before anything was submitted', () => {
    const { dialogRef } = setup({ clubCode: 'PALET-LYON', memberCode: '6195' }, {
      clubName: 'Palet Lyon',
    } as TrainingClubViewDto);

    expect(dialogRef.close).not.toHaveBeenCalled();
  });

  it('does not show a leftover error before anything was submitted', () => {
    const { fixture, store } = setup();
    store.overrideSelector(selectTrainingClubViewError, 'old error');
    store.refreshState();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.error-container')).toBeNull();
  });

  it('closes after a failed attempt followed by a successful retry', async () => {
    const { fixture, store, dialogRef } = setup();
    fixture.componentInstance.onClubCodeChange('palet-lyon');
    fixture.componentInstance.onCodeChange('6195');
    fixture.componentInstance.onJoin();
    store.overrideSelector(selectTrainingClubViewError, 'not found');
    store.refreshState();
    fixture.detectChanges();
    expect(dialogRef.close).not.toHaveBeenCalled();

    fixture.componentInstance.onJoin();
    store.overrideSelector(selectTrainingClubViewError, null);
    store.overrideSelector(selectTrainingClubView, {
      clubName: 'Palet Lyon',
    } as TrainingClubViewDto);
    store.refreshState();
    fixture.detectChanges();
    await Promise.resolve();

    expect(dialogRef.close).toHaveBeenCalledWith({ clubCode: 'PALET-LYON', memberCode: '6195' });
  });

  function failJoin(status: number | null) {
    const context = setup();
    const { fixture, store } = context;
    fixture.componentInstance.onClubCodeChange('PALET-LYON');
    fixture.componentInstance.onCodeChange('6195');
    fixture.componentInstance.onJoin();
    store.overrideSelector(selectTrainingClubViewError, 'refused');
    store.overrideSelector(selectTrainingClubViewErrorStatus, status);
    store.refreshState();
    fixture.detectChanges();
    return context;
  }

  it('says the codes are wrong when the server does not know them (404)', () => {
    const { fixture } = failJoin(404);

    const error = fixture.nativeElement.querySelector('.error-container')?.textContent;
    expect(error).toContain('Code club ou code joueur incorrect');
    expect(error).not.toContain('Impossible de contacter le serveur');
  });

  for (const [label, status] of [
    ['too many requests (429)', 429],
    ['a server failure (500)', 500],
    ['no answer at all (network)', null],
  ] as const) {
    it(`does not blame the codes for ${label}`, () => {
      const { fixture } = failJoin(status);

      const error = fixture.nativeElement.querySelector('.error-container')?.textContent;
      expect(error).toContain(
        'Impossible de contacter le serveur pour le moment. Réessayez dans un instant.',
      );
      expect(error).not.toContain('Code club ou code joueur incorrect');
    });
  }

  describe('guest tab', () => {
    function openGuestTab() {
      const context = setup();
      context.fixture.componentInstance.onModeChange('guest');
      context.fixture.detectChanges();
      return context;
    }

    it('asks for the codes of the session instead of the club ones', () => {
      const { fixture } = openGuestTab();
      const text = (fixture.nativeElement as HTMLElement).textContent;

      expect(text).toContain('Code de séance');
      expect(text).toContain('Code invité');
      expect(text).not.toContain('Code du club');
    });

    it('checks the two codes with the match of the participant', () => {
      const { fixture, store } = openGuestTab();
      const dispatchSpy = vi.spyOn(store, 'dispatch');

      fixture.componentInstance.onSessionCodeChange('123456');
      fixture.componentInstance.onGuestCodeChange('2260');
      fixture.componentInstance.onJoin();

      expect(dispatchSpy).toHaveBeenCalledWith(
        loadTrainingParticipantCurrentMatch({ sessionCode: '123456', participantCode: '2260' }),
      );
    });

    it('does not check incomplete codes', () => {
      const { fixture, store } = openGuestTab();
      const dispatchSpy = vi.spyOn(store, 'dispatch');

      fixture.componentInstance.onSessionCodeChange('1234');
      fixture.componentInstance.onGuestCodeChange('2260');
      fixture.componentInstance.onJoin();

      expect(fixture.componentInstance.canJoinAsGuest()).toBe(false);
      expect(dispatchSpy).not.toHaveBeenCalledWith(
        expect.objectContaining({ type: loadTrainingParticipantCurrentMatch.type }),
      );
    });

    it('closes with the two codes once the server knows the participant', async () => {
      const { fixture, store, dialogRef } = openGuestTab();
      fixture.componentInstance.onSessionCodeChange('123456');
      fixture.componentInstance.onGuestCodeChange('2260');
      fixture.componentInstance.onJoin();

      store.overrideSelector(selectTrainingParticipantCurrentMatch, {
        participant: { id: 'p9', name: 'Hugo', memberId: null },
      } as TrainingCurrentMatchDto);
      store.overrideSelector(selectCurrentTrainingParticipantInformations, {
        sessionCode: '123456',
        participantCode: '2260',
      });
      store.refreshState();
      fixture.detectChanges();
      await Promise.resolve();

      expect(dialogRef.close).toHaveBeenCalledWith({
        sessionCode: '123456',
        participantCode: '2260',
      });
    });

    it('saves the two codes on this device once they are accepted', () => {
      const { fixture, store } = openGuestTab();
      const dispatchSpy = vi.spyOn(store, 'dispatch');
      fixture.componentInstance.onSessionCodeChange('123456');
      fixture.componentInstance.onGuestCodeChange('2260');
      fixture.componentInstance.onJoin();

      store.overrideSelector(selectTrainingParticipantCurrentMatch, {
        participant: { id: 'p9', name: 'Hugo', memberId: null },
      } as TrainingCurrentMatchDto);
      store.overrideSelector(selectCurrentTrainingParticipantInformations, {
        sessionCode: '123456',
        participantCode: '2260',
      });
      store.refreshState();
      fixture.detectChanges();

      // One action: it writes the storage and updates the store, so that coming back without
      // reloading the page finds the codes too.
      expect(dispatchSpy).toHaveBeenCalledWith(
        updateLocalStorageData({
          data: {
            [STORAGE_TRAINING_GUEST_SESSION_CODE_KEY]: '123456',
            [STORAGE_TRAINING_GUEST_CODE_KEY]: '2260',
          },
        }),
      );
    });

    it('prefills the codes saved on this device, ready to be confirmed', () => {
      const context = setup(null, null, { sessionCode: '123456', participantCode: '2260' });
      context.fixture.componentInstance.onModeChange('guest');
      context.fixture.detectChanges();

      const digits = Array.from(
        context.fixture.nativeElement.querySelectorAll(
          'input.code-input',
        ) as NodeListOf<HTMLInputElement>,
      ).map((input) => input.value);
      expect(digits).toEqual(['1', '2', '3', '4', '5', '6', '2', '2', '6', '0']);
      expect(context.fixture.componentInstance.canJoinAsGuest()).toBe(true);
    });

    it('forgets the saved codes when the server refuses them', () => {
      const context = setup(null, null, { sessionCode: '123456', participantCode: '2260' });
      const dispatchSpy = vi.spyOn(context.store, 'dispatch');
      context.fixture.componentInstance.onModeChange('guest');
      context.fixture.componentInstance.onJoin();

      context.store.overrideSelector(selectTrainingParticipantCurrentMatchError, 'invalide');
      context.store.refreshState();
      context.fixture.detectChanges();

      expect(dispatchSpy).toHaveBeenCalledWith(forgetTrainingGuestAccess());
      expect(dispatchSpy).toHaveBeenCalledWith(
        removeLocalStorageData({ key: STORAGE_TRAINING_GUEST_SESSION_CODE_KEY }),
      );
    });

    it('keeps the saved codes when other, mistyped ones are refused', () => {
      const context = setup(null, null, { sessionCode: '123456', participantCode: '2260' });
      const dispatchSpy = vi.spyOn(context.store, 'dispatch');
      context.fixture.componentInstance.onModeChange('guest');
      context.fixture.componentInstance.onGuestCodeChange('9999');
      context.fixture.componentInstance.onJoin();

      context.store.overrideSelector(selectTrainingParticipantCurrentMatchError, 'invalide');
      context.store.refreshState();
      context.fixture.detectChanges();

      expect(dispatchSpy).not.toHaveBeenCalledWith(forgetTrainingGuestAccess());
    });

    it('says the codes are wrong when the server refuses them', () => {
      const { fixture, store, dialogRef } = openGuestTab();
      fixture.componentInstance.onSessionCodeChange('123456');
      fixture.componentInstance.onGuestCodeChange('9999');
      fixture.componentInstance.onJoin();

      store.overrideSelector(selectTrainingParticipantCurrentMatchError, 'invalide');
      store.refreshState();
      fixture.detectChanges();

      expect(dialogRef.close).not.toHaveBeenCalled();
      expect(fixture.nativeElement.querySelector('.error-container')?.textContent).toContain(
        'Code de séance ou code invité incorrect',
      );
    });
  });

  it('closes the dialog with undefined on cancel', () => {
    const { fixture, dialogRef } = setup();

    fixture.componentInstance.onCancel();

    expect(dialogRef.close).toHaveBeenCalledWith();
  });
});
