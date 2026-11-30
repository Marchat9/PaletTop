import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { SuperAdminSessionCancelPopupComponent } from './super-admin-session-cancel-popup';

function setup() {
  const dialogRef = { close: vi.fn() };
  TestBed.configureTestingModule({
    imports: [SuperAdminSessionCancelPopupComponent],
    providers: [
      { provide: DialogRef, useValue: dialogRef },
      { provide: DIALOG_DATA, useValue: { sessionCode: 'S77QA' } },
    ],
  });
  const fixture = TestBed.createComponent(SuperAdminSessionCancelPopupComponent);
  fixture.detectChanges();
  return { fixture, component: fixture.componentInstance, dialogRef };
}

describe('SuperAdminSessionCancelPopupComponent', () => {
  it('confirm disabled until the code matches, case and spaces ignored', () => {
    const { component } = setup();
    expect(component.canConfirm()).toBe(false);

    component.onCodeChange('S77Q');
    expect(component.canConfirm()).toBe(false);

    component.onCodeChange('  s77qa ');
    expect(component.canConfirm()).toBe(true);

    component.onCodeChange('s77 qa');
    expect(component.canConfirm()).toBe(true);
  });

  it('closes with the code typed, normalized', () => {
    const { component, dialogRef } = setup();

    component.onCodeChange(' s77qa');
    component.onConfirm();

    expect(dialogRef.close).toHaveBeenCalledWith('S77QA');
  });

  it('does not close on confirm while the code does not match', () => {
    const { component, dialogRef } = setup();

    component.onCodeChange('nope');
    component.onConfirm();

    expect(dialogRef.close).not.toHaveBeenCalled();
  });
});
