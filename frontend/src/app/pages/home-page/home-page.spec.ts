import { Dialog } from '@angular/cdk/dialog';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { provideMockStore } from '@ngrx/store/testing';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { HomePageComponent } from './home-page';

function openJoinPopupClosingWith(result: unknown) {
  const router = { navigate: vi.fn() };
  const dialog = { open: vi.fn().mockReturnValue({ closed: of(result) }) };
  TestBed.configureTestingModule({
    providers: [
      { provide: Router, useValue: router },
      { provide: Dialog, useValue: dialog },
      provideMockStore(),
    ],
  });

  const component = TestBed.runInInjectionContext(() => new HomePageComponent());
  component.openModaleTrainingJoin();
  return router;
}

describe('HomePageComponent', () => {
  it('opens the club page of the player once the sign-in popup closes', () => {
    const router = openJoinPopupClosingWith({ clubCode: 'PALET-LYON', memberCode: '6195' });

    expect(router.navigate).toHaveBeenCalledWith(['/player/training', 'PALET-LYON', '6195']);
  });

  it('opens the session of a guest, who has no club page', () => {
    const router = openJoinPopupClosingWith({ sessionCode: '123456', participantCode: '4321' });

    expect(router.navigate).toHaveBeenCalledWith(['/player/training/guest', '123456', '4321']);
  });

  it('stays on the home page when the popup is dismissed', () => {
    const router = openJoinPopupClosingWith(undefined);

    expect(router.navigate).not.toHaveBeenCalled();
  });
});
