import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { TrainingParticipantAdminDto } from 'src/app/store/training/training.models';
import { RemovePlayerPopup, RemovePlayerPopupData } from './remove-player-popup';

const PLAYERS = [
  { id: 'p1', name: 'Camille', status: 'PRESENT', code: '1111' },
  { id: 'p2', name: 'Jo', status: 'PRESENT', code: '2222' },
] as TrainingParticipantAdminDto[];

function setup(extra: Partial<RemovePlayerPopupData> = {}) {
  const dialogRef = { close: vi.fn() };
  const data: RemovePlayerPopupData = { participants: PLAYERS, mobile: false, ...extra };
  TestBed.configureTestingModule({
    imports: [RemovePlayerPopup],
    providers: [
      { provide: DialogRef, useValue: dialogRef },
      { provide: DIALOG_DATA, useValue: data },
    ],
  });
  const fixture = TestBed.createComponent(RemovePlayerPopup);
  fixture.detectChanges();
  const host = fixture.nativeElement as HTMLElement;
  const click = (label: string, nth = 0) =>
    Array.from(host.querySelectorAll<HTMLElement>('app-button'))
      .filter((button) => button.textContent?.includes(label))
      .at(nth)
      ?.querySelector<HTMLElement>('.button')
      ?.click();
  return { host, dialogRef, click };
}

describe('RemovePlayerPopup', () => {
  it('asks which player to remove and lists every present player', () => {
    const { host } = setup();

    expect(host.textContent).toContain('Quel joueur retirer ?');
    expect(host.textContent).toContain('Camille');
    expect(host.textContent).toContain('Jo');
  });

  it('explains what happens before and after the first round', () => {
    const { host } = setup();

    expect(host.textContent).toContain(
      'Avant le round 1, le joueur est simplement enlevé de la liste.',
    );
    expect(host.textContent).toContain(
      'il est marqué « parti » et ses résultats déjà joués sont conservés',
    );
  });

  it('closes with the chosen player', () => {
    const { dialogRef, click } = setup();

    click('Retirer', 1);

    expect(dialogRef.close).toHaveBeenCalledWith(PLAYERS[1]);
  });

  it('closes with nothing on « Fermer »', () => {
    const { dialogRef, click } = setup();

    click('Fermer');

    expect(dialogRef.close).toHaveBeenCalledWith(undefined);
  });

  it('disables a player of an active fixed team and says why', () => {
    const { host, dialogRef, click } = setup({ lockedIds: ['p1'] });

    expect(host.textContent).toContain('équipe fixe');
    click('Retirer', 0);
    expect(dialogRef.close).not.toHaveBeenCalled();
    click('Retirer', 1);
    expect(dialogRef.close).toHaveBeenCalledWith(PLAYERS[1]);
  });

  it('says so when nobody is left to remove', () => {
    const { host } = setup({ participants: [] });

    expect(host.textContent).toContain('Aucun joueur à retirer');
  });

  it('draws a sheet handle on mobile only', () => {
    expect(setup({ mobile: true }).host.querySelector('.handle')).not.toBeNull();
    TestBed.resetTestingModule();
    expect(setup().host.querySelector('.handle')).toBeNull();
  });
});
