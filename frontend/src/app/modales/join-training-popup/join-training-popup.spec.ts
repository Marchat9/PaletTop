import { DialogModule, DialogRef } from '@angular/cdk/dialog';
import { TestBed } from '@angular/core/testing';
import { MockStore, provideMockStore } from '@ngrx/store/testing';
import { describe, expect, it, vi } from 'vitest';
import { loadTrainingClubView } from 'src/app/store/training/training.actions';
import { TrainingClubViewDto } from 'src/app/store/training/training.models';
import {
  selectSavedTrainingClubAccess,
  selectTrainingClubView,
  selectTrainingClubViewError,
  selectTrainingClubViewErrorStatus,
  selectTrainingClubViewIsLoading,
} from 'src/app/store/training/training.selectors';
import { JoinTrainingPopup } from './join-training-popup';

interface SavedAccess {
  clubCode: string;
  memberCode: string;
}

function setup(saved: SavedAccess | null = null, leftoverView: TrainingClubViewDto | null = null) {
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

  it('closes with the normalised club code and the player code once the club view loads', () => {
    const { fixture, store, dialogRef } = setup();
    fixture.componentInstance.onClubCodeChange(' palet-lyon ');
    fixture.componentInstance.onCodeChange('6195');
    fixture.componentInstance.onJoin();

    store.overrideSelector(selectTrainingClubView, {
      clubName: 'Palet Lyon',
    } as TrainingClubViewDto);
    store.refreshState();
    fixture.detectChanges();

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

  it('closes after a failed attempt followed by a successful retry', () => {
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
        'Impossible de contacter le serveur pour le moment. Réessaie dans un instant.',
      );
      expect(error).not.toContain('Code club ou code joueur incorrect');
    });
  }

  it('closes the dialog with undefined on cancel', () => {
    const { fixture, dialogRef } = setup();

    fixture.componentInstance.onCancel();

    expect(dialogRef.close).toHaveBeenCalledWith();
  });
});
