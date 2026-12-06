import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { NotAPlayerPopup, NotAPlayerPopupData } from './not-a-player-popup';

function setup(extra: Partial<NotAPlayerPopupData> = {}) {
  const dialogRef = { close: vi.fn() };
  const data: NotAPlayerPopupData = { canRegister: true, mobile: false, ...extra };
  TestBed.configureTestingModule({
    imports: [NotAPlayerPopup],
    providers: [
      { provide: DialogRef, useValue: dialogRef },
      { provide: DIALOG_DATA, useValue: data },
    ],
  });
  const fixture = TestBed.createComponent(NotAPlayerPopup);
  fixture.detectChanges();
  const host = fixture.nativeElement as HTMLElement;
  const find = (label: string) =>
    Array.from(host.querySelectorAll<HTMLElement>('app-button')).find((button) =>
      button.textContent?.includes(label),
    );
  const click = (label: string) => find(label)?.querySelector<HTMLElement>('.button')?.click();
  return { host, dialogRef, find, click };
}

describe('NotAPlayerPopup', () => {
  it('explains why the admin cannot play yet', () => {
    const { host } = setup();

    expect(host.textContent).toContain("Vous n'êtes pas inscrit comme joueur");
    expect(host.textContent).toContain(
      "Pour jouer vos matchs, vous devez d'abord vous inscrire dans la liste des joueurs de cette séance.",
    );
    expect(host.textContent).toContain("Pour l'instant, vous gérez la séance sans jouer.");
  });

  it('says where to be named as the player of the group: the « C’est moi » switch of a member', () => {
    const { host } = setup({ canRegister: false });

    expect(host.textContent).toContain('fiche');
    expect(host.textContent).toContain('C’est moi');
  });

  it("closes with « register » on « M'inscrire comme joueur »", () => {
    const { dialogRef, click } = setup();

    click("M'inscrire comme joueur");

    expect(dialogRef.close).toHaveBeenCalledWith('register');
  });

  it('closes with nothing on « Fermer »', () => {
    const { dialogRef, click } = setup();

    click('Fermer');

    expect(dialogRef.close).toHaveBeenCalledWith(undefined);
  });

  it('only offers « Fermer » when the admin cannot be registered', () => {
    const { find } = setup({ canRegister: false });

    expect(find("M'inscrire comme joueur")).toBeUndefined();
    expect(find('Fermer')).toBeDefined();
  });

  it('draws a sheet handle on mobile only', () => {
    expect(setup({ mobile: true }).host.querySelector('.handle')).not.toBeNull();
    TestBed.resetTestingModule();
    expect(setup().host.querySelector('.handle')).toBeNull();
  });
});
