import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import {
  SuperAdminTrainingSessionDetailDto,
  SuperAdminTrainingSessionRowDto,
} from 'src/app/services/super-admin-training.service';
import {
  TrainingMatchDto,
  TrainingRoundDto,
  TrainingSessionPublicDto,
  TrainingSessionStatus,
  TrainingTeamDto,
} from 'src/app/store/training/training.models';
import { TrainingMatchesTabComponent } from './training-matches-tab';

function row(id: string, status: TrainingSessionStatus): SuperAdminTrainingSessionRowDto {
  return {
    id,
    code: `S-${id}`,
    date: '2026-11-23T18:00:00.000Z',
    status,
    closedAt: null,
    closedBy: null,
    participantsCount: 8,
    roundsCount: 2,
    validatedMatchesCount: 1,
    lastActivityAt: null,
    restoreStatus: null,
  };
}

function team(name: string): TrainingTeamDto {
  return { id: name, name, members: [] } as unknown as TrainingTeamDto;
}

function match(
  id: string,
  overrides: Partial<TrainingMatchDto> & Pick<TrainingMatchDto, 'status'>,
): TrainingMatchDto {
  return {
    id,
    teamA: team(`A${id}`),
    teamB: team(`B${id}`),
    isBye: false,
    plateNumber: Number(id),
    scoreA: 13,
    scoreB: 7,
    ...overrides,
  };
}

function round(
  roundNumber: number,
  status: 'OPEN' | 'CLOSED',
  matches: TrainingMatchDto[],
): TrainingRoundDto {
  return { id: `round-${roundNumber}`, roundNumber, status, matches };
}

function detail(sessionId: string, rounds: TrainingRoundDto[]): SuperAdminTrainingSessionDetailDto {
  return {
    session: { id: sessionId, participants: [] } as unknown as TrainingSessionPublicDto,
    rounds,
    hasUnvalidatedMatchInLastRound: false,
    autoClose: null,
  };
}

const ROUNDS = [
  round(1, 'CLOSED', [
    match('1', {
      status: 'VALIDATED',
      startedAt: '2026-11-23T18:00:00.000Z',
      finishedAt: '2026-11-23T18:20:00.000Z',
    }),
  ]),
  round(2, 'OPEN', [
    match('2', { status: 'ENDED' }),
    match('3', { status: 'PENDING', scoreA: 0, scoreB: 0 }),
    match('4', { status: 'VALIDATED', isBye: true, teamB: null, plateNumber: null }),
  ]),
];

function setup(inputs: {
  sessions?: SuperAdminTrainingSessionRowDto[];
  sessionId?: string | null;
  detail?: SuperAdminTrainingSessionDetailDto | null;
  error?: string | null;
}) {
  TestBed.configureTestingModule({ imports: [TrainingMatchesTabComponent] });
  const fixture = TestBed.createComponent(TrainingMatchesTabComponent);
  fixture.componentRef.setInput('sessions', inputs.sessions ?? [row('s1', 'OPEN')]);
  fixture.componentRef.setInput('sessionId', inputs.sessionId ?? 's1');
  fixture.componentRef.setInput('detail', inputs.detail ?? null);
  fixture.componentRef.setInput('error', inputs.error ?? null);
  fixture.detectChanges();
  return { fixture, component: fixture.componentInstance };
}

function text(fixture: { nativeElement: unknown }): string {
  return ((fixture.nativeElement as HTMLElement).textContent ?? '').replace(/\s+/g, ' ');
}

describe('TrainingMatchesTabComponent', () => {
  it('shows the matches of the latest round by default, ordered by plate', () => {
    const { fixture, component } = setup({ detail: detail('s1', ROUNDS) });

    expect(component.round()?.roundNumber).toBe(2);
    const plates = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr td:first-child'),
    ).map((cell) => cell.textContent?.trim());
    expect(plates).toEqual(['2', '3', '—']);
  });

  it('counts the matches of the round by state', () => {
    const { component } = setup({ detail: detail('s1', ROUNDS) });

    expect(component.validatedCount()).toBe('0');
    expect(component.notValidatedCount()).toBe('2');
    expect(component.byeCount()).toBe('1');
  });

  it('reads the average duration of the matches that have one', () => {
    const { component } = setup({ detail: detail('s1', ROUNDS) });
    expect(component.averageDuration()).toBe('—');

    component.onRoundChange('round-1');

    expect(component.averageDuration()).toBe('20 min');
  });

  it('filters the matches of the round', () => {
    const { component } = setup({ detail: detail('s1', ROUNDS) });

    component.onFilterChange('bye');

    expect(component.rows().map((view) => view.id)).toEqual(['4']);
    expect(component.rows()[0].state.label).toBe('Exempté');
    expect(component.rows()[0].teamB).toBe('—');
  });

  it('marks the open round and the cancelled session in the selects', () => {
    const { component } = setup({
      sessions: [row('s1', 'OPEN'), row('s2', 'CANCELLED'), row('s3', 'CLOSED')],
      detail: detail('s1', ROUNDS),
    });

    expect(component.roundOptions().map((option) => option.label)).toEqual([
      'Manche 1',
      'Manche 2 · en cours',
    ]);
    expect(component.sessionOptions().map((option) => option.label)).toEqual([
      '23/11/2026 · S-s1 · ouverte',
      '23/11/2026 · S-s2 · annulée',
      '23/11/2026 · S-s3',
    ]);
  });

  it('waits for the detail of the session picked, not showing the previous one meanwhile', () => {
    const { fixture } = setup({ sessionId: 's2', detail: detail('s1', ROUNDS) });

    expect(text(fixture)).toContain('Chargement des matchs');
    expect(fixture.nativeElement.querySelector('table')).toBeNull();
  });

  it('shows the error of the detail', () => {
    const { fixture } = setup({ error: 'Séance introuvable.' });

    expect(text(fixture)).toContain('Séance introuvable.');
  });

  it('says when the session has no round', () => {
    const { fixture } = setup({ detail: detail('s1', []) });

    expect(text(fixture)).toContain('Aucune manche lancée dans cette session.');
  });

  it('says when the training has no session', () => {
    const { fixture } = setup({ sessions: [], sessionId: null });

    expect(text(fixture)).toContain('Aucune session pour le moment');
  });

  it('asks for the session picked and goes back to the latest round', () => {
    const { component } = setup({ detail: detail('s1', ROUNDS) });
    const picked: string[] = [];
    component.sessionChange.subscribe((id) => picked.push(id));
    component.onRoundChange('round-1');

    component.onSessionChange('s2');

    expect(picked).toEqual(['s2']);
    expect(component.round()?.roundNumber).toBe(2);
  });
});
