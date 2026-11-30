import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import {
  RestoredSessionStatus,
  SuperAdminSessionRestorePopupComponent,
} from './super-admin-session-restore-popup';

function setup(targetStatus: RestoredSessionStatus) {
  const dialogRef = { close: vi.fn() };
  TestBed.configureTestingModule({
    imports: [SuperAdminSessionRestorePopupComponent],
    providers: [
      { provide: DialogRef, useValue: dialogRef },
      {
        provide: DIALOG_DATA,
        useValue: {
          sessionCode: 'S12XY',
          trainingName: 'Palet Club du Lundi',
          sessionDate: '2026-11-02T18:00:00.000Z',
          closedAt: '2026-11-09T12:00:00.000Z',
          targetStatus,
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(SuperAdminSessionRestorePopupComponent);
  fixture.detectChanges();
  return { fixture, component: fixture.componentInstance, dialogRef };
}

describe('SuperAdminSessionRestorePopupComponent', () => {
  it('restore popup labels the button with the target status', () => {
    const open = setup('OPEN');
    expect(open.component.confirmLabel).toBe('Rétablir en « Ouverte »');
    expect((open.fixture.nativeElement as HTMLElement).textContent).toContain(
      'Rétablir en « Ouverte »',
    );

    TestBed.resetTestingModule();
    const closed = setup('CLOSED');
    expect(closed.component.confirmLabel).toBe('Rétablir en « Clôturée »');
  });

  it('closes with true on confirm', () => {
    const { component, dialogRef } = setup('CLOSED');

    component.onConfirm();

    expect(dialogRef.close).toHaveBeenCalledWith(true);
  });

  // Cancelling an open session sets its closing date: that date is the cancellation.
  it('dates the cancellation of a session that was open', () => {
    const { fixture } = setup('OPEN');

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('annulée le 09/11/2026');
    expect(text).not.toContain('clôturée le');
  });

  // A closed session keeps its closing date when cancelled: no cancellation date is known.
  it('dates the closing, not the cancellation, of a session that was closed', () => {
    const { fixture } = setup('CLOSED');

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('clôturée le 09/11/2026');
    expect(text).not.toContain('annulée le');
  });

  it('names the session, its training and its date in the subtitle', () => {
    const { fixture } = setup('OPEN');

    const subtitle = (fixture.nativeElement as HTMLElement).querySelector('.subtitle');
    expect(subtitle?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
      'Session S12XY · Palet Club du Lundi · 02/11/2026 · annulée le 09/11/2026',
    );
  });
});
