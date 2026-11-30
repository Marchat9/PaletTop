import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { SuperAdminSessionForceClosePopupComponent } from './super-admin-session-force-close-popup';

function setup(roundNumber: number | null = null) {
  const dialogRef = { close: vi.fn() };
  TestBed.configureTestingModule({
    imports: [SuperAdminSessionForceClosePopupComponent],
    providers: [
      { provide: DialogRef, useValue: dialogRef },
      {
        provide: DIALOG_DATA,
        useValue: {
          sessionCode: 'S-77QA',
          pendingSummary: "La manche 3 n'est pas terminée.",
          roundNumber,
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(SuperAdminSessionForceClosePopupComponent);
  fixture.detectChanges();
  return { fixture, component: fixture.componentInstance, dialogRef };
}

describe('SuperAdminSessionForceClosePopupComponent', () => {
  it('returns KEEP_SCORED by default', () => {
    const { component, dialogRef } = setup();

    component.onConfirm();

    expect(dialogRef.close).toHaveBeenCalledWith('KEEP_SCORED');
  });

  it('returns the strategy chosen', () => {
    const { component, dialogRef } = setup();

    component.onStrategyChange('DROP_ROUND');
    component.onConfirm();

    expect(dialogRef.close).toHaveBeenCalledWith('DROP_ROUND');
  });

  it('closes without a result on cancel', () => {
    const { component, dialogRef } = setup();

    component.onCancel();

    expect(dialogRef.close).toHaveBeenCalledWith();
  });

  it('shows the pending summary', () => {
    const { fixture } = setup();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      "La manche 3 n'est pas terminée.",
    );
  });

  it('names the current round in the options when it is known', () => {
    const { fixture } = setup(3);

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Retirer toute la manche 3');
    expect(text).toContain('Seules les manches 1 à 2 comptent dans le classement.');
  });

  it('says no round counts when the first one is dropped', () => {
    const { fixture } = setup(1);

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Retirer toute la manche 1');
    expect(text).toContain('Aucune manche ne compte dans le classement.');
  });

  it('keeps the generic wording without the current round', () => {
    const { fixture } = setup(null);

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Retirer toute la manche en cours');
    expect(text).toContain('Seules les manches précédentes comptent dans le classement.');
  });
});
