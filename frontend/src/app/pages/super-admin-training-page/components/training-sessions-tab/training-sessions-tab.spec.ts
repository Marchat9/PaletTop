import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { SuperAdminTrainingSessionRowDto } from 'src/app/services/super-admin-training.service';
import { TrainingSessionStatus } from 'src/app/store/training/training.models';
import { TrainingSessionsTabComponent } from './training-sessions-tab';

function row(
  id: string,
  status: TrainingSessionStatus,
  overrides: Partial<SuperAdminTrainingSessionRowDto> = {},
): SuperAdminTrainingSessionRowDto {
  return {
    id,
    code: `S-${id}`,
    date: '2026-11-23T18:00:00.000Z',
    status,
    closedAt: status === 'OPEN' ? null : '2026-11-23T21:00:00.000Z',
    closedBy: status === 'CLOSED' ? 'ORGANIZER' : status === 'CANCELLED' ? 'SUPER_ADMIN' : null,
    participantsCount: 12,
    roundsCount: 4,
    validatedMatchesCount: 10,
    lastActivityAt: null,
    restoreStatus: status === 'CANCELLED' ? 'CLOSED' : null,
    ...overrides,
  };
}

function setup(sessions: SuperAdminTrainingSessionRowDto[]) {
  TestBed.configureTestingModule({ imports: [TrainingSessionsTabComponent] });
  const fixture = TestBed.createComponent(TrainingSessionsTabComponent);
  fixture.componentRef.setInput('sessions', sessions);
  fixture.detectChanges();
  return { fixture, component: fixture.componentInstance };
}

/** Text of each history row, in order. */
function historyRows(element: HTMLElement): string[] {
  return Array.from(element.querySelectorAll('.history tbody tr')).map(
    (tr) => tr.textContent ?? '',
  );
}

describe('TrainingSessionsTabComponent', () => {
  it('shows Rétablir only on cancelled rows', () => {
    const { fixture } = setup([row('1', 'CLOSED'), row('2', 'CANCELLED'), row('3', 'CLOSED')]);

    const rows = historyRows(fixture.nativeElement as HTMLElement);

    expect(rows).toHaveLength(3);
    expect(rows.map((text) => text.includes('Rétablir'))).toEqual([false, true, false]);
    expect(rows.map((text) => text.includes('Annuler'))).toEqual([true, false, true]);
  });

  it('reads the closing origin, a cancelled session reading as cancelled', () => {
    const { fixture } = setup([
      row('1', 'CLOSED', { closedBy: 'AUTO' }),
      row('2', 'CANCELLED'),
      row('3', 'CLOSED', { closedBy: 'SUPER_ADMIN' }),
    ]);

    const rows = historyRows(fixture.nativeElement as HTMLElement);

    expect(rows[0]).toContain('automatique (inactivité)');
    expect(rows[1]).toContain('annulée par le super-admin');
    expect(rows[2]).toContain('par le super-admin');
  });

  it('shows the open session apart from the history, with its actions', () => {
    const { fixture, component } = setup([row('1', 'OPEN'), row('2', 'CLOSED')]);
    const requested: string[] = [];
    component.forceCloseRequested.subscribe((session) => requested.push(session.id));

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('.open-session')?.textContent).toContain('Forcer la clôture');
    expect(historyRows(element)).toHaveLength(1);

    const forceClose = Array.from(element.querySelectorAll('.open-session app-button')).find(
      (button) => button.textContent?.includes('Forcer la clôture'),
    );
    (forceClose?.querySelector('.button') as HTMLElement | null)?.click();

    expect(requested).toEqual(['1']);
  });
});
