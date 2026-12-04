import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import {
  SuperAdminTrainingSessionAutoCloseDto,
  SuperAdminTrainingSessionDetailDto,
  SuperAdminTrainingSessionRowDto,
} from 'src/app/services/super-admin-training.service';
import {
  TrainingSessionPublicDto,
  TrainingSessionStatus,
  TrainingTeamDto,
} from 'src/app/store/training/training.models';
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

  it('puts a vs between the two teams of a match, and none on a bye', () => {
    const { fixture } = setup([row('1', 'OPEN')]);
    const team = (name: string) => ({ id: name, name, members: [] }) as unknown as TrainingTeamDto;
    fixture.componentRef.setInput('openSessionDetail', {
      session: { id: '1', participants: [] } as unknown as TrainingSessionPublicDto,
      rounds: [
        {
          id: 'round-1',
          roundNumber: 1,
          status: 'OPEN',
          matches: [
            {
              id: 'm1',
              status: 'PENDING',
              isBye: false,
              teamA: team('Les As'),
              teamB: team('Les Rois'),
              scoreA: 0,
              scoreB: 0,
            },
            {
              id: 'm2',
              status: 'VALIDATED',
              isBye: true,
              teamA: team('Les Valets'),
              teamB: null,
              scoreA: 0,
              scoreB: 0,
            },
          ],
        },
      ],
      hasUnvalidatedMatchInLastRound: false,
      autoClose: null,
    } satisfies SuperAdminTrainingSessionDetailDto);
    fixture.detectChanges();

    const lines = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('.match-line-teams'),
    );
    expect(lines.map((line) => line.querySelector('.vs') !== null)).toEqual([true, false]);
    // The gap between the spans is the flex gap: the text only holds what each span says.
    expect(
      lines.map((line) => Array.from(line.children).map((child) => child.textContent?.trim())),
    ).toEqual([['Les As', 'vs', 'Les Rois'], ['Les Valets']]);
  });

  describe('see the matches', () => {
    it('asks for the matches of the open session', () => {
      const { fixture, component } = setup([row('1', 'OPEN'), row('2', 'CLOSED')]);
      const requested: string[] = [];
      component.matchesRequested.subscribe((session) => requested.push(session.id));

      const button = Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll('.open-session app-button'),
      ).find((candidate) => candidate.textContent?.includes('Voir les matchs'));
      (button?.querySelector('.button') as HTMLElement | null)?.click();

      expect(requested).toEqual(['1']);
    });

    it('asks for the matches of a session of the history, cancelled ones included', () => {
      const { fixture, component } = setup([row('1', 'CLOSED'), row('2', 'CANCELLED')]);
      const requested: string[] = [];
      component.matchesRequested.subscribe((session) => requested.push(session.id));

      const rows = Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll('.history tbody tr'),
      );
      for (const historyRow of rows) {
        const button = Array.from(historyRow.querySelectorAll('app-button')).find((candidate) =>
          candidate.textContent?.includes('Matchs'),
        );
        (button?.querySelector('.button') as HTMLElement | null)?.click();
      }

      expect(requested).toEqual(['1', '2']);
    });
  });

  describe('auto-close of the open session', () => {
    function autoClose(
      overrides: Partial<SuperAdminTrainingSessionAutoCloseDto> = {},
    ): SuperAdminTrainingSessionAutoCloseDto {
      return {
        enabled: true,
        idleHours: 24,
        eligibleFrom: '2026-12-02T10:00:00.000Z',
        idleElapsed: false,
        blockedByRound: null,
        closesRound: null,
        dropsRound: null,
        eligible: false,
        ...overrides,
      };
    }

    /** The text of the auto-close line once the open session's detail carries this reading. */
    function autoCloseText(reading: SuperAdminTrainingSessionAutoCloseDto | null): string | null {
      const { fixture } = setup([row('1', 'OPEN')]);
      fixture.componentRef.setInput('openSessionDetail', {
        session: { id: '1', participants: [] } as unknown as TrainingSessionPublicDto,
        rounds: [],
        hasUnvalidatedMatchInLastRound: false,
        autoClose: reading,
      } satisfies SuperAdminTrainingSessionDetailDto);
      fixture.detectChanges();
      const line = (fixture.nativeElement as HTMLElement).querySelector('.auto-close');
      return line ? (line.textContent ?? '').replace(/\s+/g, ' ').trim() : null;
    }

    it('says the session is eligible, and the round that closes with it', () => {
      const text = autoCloseText(autoClose({ idleElapsed: true, eligible: true, closesRound: 2 }));

      expect(text).toContain('Éligible à la clôture automatique');
      expect(text).toContain('prochain passage du job');
      expect(text).toContain('La manche 2 sera clôturée avec elle');
    });

    it('says the round no match of which has begun is deleted', () => {
      const text = autoCloseText(autoClose({ idleElapsed: true, eligible: true, dropsRound: 2 }));

      expect(text).toContain('Éligible à la clôture automatique');
      expect(text).toContain("La manche 2, dont aucun match n'a commencé, sera supprimée");
    });

    it('says from when the session will be eligible while it is not idle long enough', () => {
      const text = autoCloseText(autoClose());

      expect(text).toContain('Pas encore éligible');
      expect(text).toContain('24 h sans activité');
    });

    it('says an idle session is kept open by a match begun or left to validate', () => {
      const text = autoCloseText(autoClose({ idleElapsed: true, blockedByRound: 3 }));

      expect(text).toContain('Non éligible : manche en cours');
      expect(text).toContain('la manche 3 a un match commencé ou à valider');
    });

    it('says the auto-close is switched off', () => {
      const text = autoCloseText(autoClose({ enabled: false, idleElapsed: true }));

      expect(text).toContain('Clôture automatique désactivée');
    });

    it('shows nothing before the detail is loaded', () => {
      expect(autoCloseText(null)).toBeNull();
    });
  });
});
