import { Dialog } from '@angular/cdk/dialog';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { provideMockStore } from '@ngrx/store/testing';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { HomePageComponent } from './home-page';

describe('HomePageComponent', () => {
  it('opens the club page of the player once the sign-in popup closes', () => {
    const router = { navigate: vi.fn() };
    const dialog = {
      open: vi.fn().mockReturnValue({ closed: of({ clubCode: 'PALET-LYON', memberCode: '6195' }) }),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: Router, useValue: router },
        { provide: Dialog, useValue: dialog },
        provideMockStore(),
      ],
    });

    const component = TestBed.runInInjectionContext(() => new HomePageComponent());
    component.openModaleTrainingJoin();

    expect(router.navigate).toHaveBeenCalledWith(['/player/training/PALET-LYON/6195']);
  });
});
