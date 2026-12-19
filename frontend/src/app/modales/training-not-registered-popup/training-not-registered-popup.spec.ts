import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import {
  TrainingNotRegisteredPopup,
  TrainingNotRegisteredPopupData,
} from './training-not-registered-popup';

function setup() {
  const dialogRef = { close: vi.fn() };
  const data: TrainingNotRegisteredPopupData = { sessionLabel: 'Tournoi du jeudi' };
  TestBed.configureTestingModule({
    imports: [TrainingNotRegisteredPopup],
    providers: [
      { provide: DialogRef, useValue: dialogRef },
      { provide: DIALOG_DATA, useValue: data },
    ],
  });
  const fixture = TestBed.createComponent(TrainingNotRegisteredPopup);
  fixture.detectChanges();
  return { host: fixture.nativeElement as HTMLElement, dialogRef };
}

describe('TrainingNotRegisteredPopup', () => {
  it('names the session the player is not registered to', () => {
    const { host } = setup();

    expect(host.textContent).toContain("Vous n'êtes pas");
    expect(host.textContent).toContain('inscrit');
    expect(host.textContent).toContain('« Tournoi du jeudi »');
    expect(host.textContent).toContain("Demandez à l'organisateur de vous inscrire");
  });

  it('closes on « Compris »', () => {
    const { host, dialogRef } = setup();

    host.querySelector<HTMLElement>('app-button .button')?.click();

    expect(dialogRef.close).toHaveBeenCalled();
    expect(host.querySelector('app-button')?.textContent).toContain('Compris');
  });
});
