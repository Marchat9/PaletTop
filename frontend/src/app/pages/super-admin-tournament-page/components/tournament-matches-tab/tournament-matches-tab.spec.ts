import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import {
  MatchesSessionDto,
  SessionMatchDto,
  SessionStatus,
} from 'src/app/models/matches-session.model';
import { TournamentMatchesTabComponent } from './tournament-matches-tab';

function match(id: string, overrides: Partial<SessionMatchDto> = {}): SessionMatchDto {
  return {
    id,
    status: 'PENDING',
    isBye: false,
    scoreA: 0,
    scoreB: 0,
    plateNumber: null,
    teamA: { id: `${id}-a`, number: 1, name: `Équipe ${id} A` },
    teamB: { id: `${id}-b`, number: 1, name: `Équipe ${id} B` },
    poolNumber: null,
    group: null,
    startedAt: null,
    finishedAt: null,
    duration: null,
    ...overrides,
  };
}

function round(
  id: string,
  sessionNumber: number,
  matches: SessionMatchDto[],
  status = SessionStatus.CLOSED,
): MatchesSessionDto {
  return { id, sessionNumber, status, isDrawnRound: true, matches };
}

const ROUND_1 = round('r1', 1, [match('m1', { status: 'VALIDATED', plateNumber: 1 })]);
const ROUND_2 = round(
  'r2',
  2,
  [
    match('pending', { status: 'PENDING', plateNumber: 1 }),
    match('ongoing', { status: 'ONGOING', plateNumber: 2 }),
    match('ended', { status: 'ENDED', plateNumber: 3, scoreA: 13, scoreB: 7 }),
    match('validated', { status: 'VALIDATED', plateNumber: 4, scoreA: 13, scoreB: 2 }),
    match('bye', {
      status: 'VALIDATED',
      isBye: true,
      byeWin: true,
      teamB: null,
      scoreA: 13,
      scoreB: 6,
    }),
  ],
  SessionStatus.OPEN,
);

function setup(rounds: MatchesSessionDto[]) {
  TestBed.configureTestingModule({ imports: [TournamentMatchesTabComponent] });
  const fixture = TestBed.createComponent(TournamentMatchesTabComponent);
  fixture.componentRef.setInput('rounds', rounds);
  fixture.detectChanges();
  const element = fixture.nativeElement as HTMLElement;

  function rows(): HTMLTableRowElement[] {
    return [...element.querySelectorAll<HTMLTableRowElement>('tbody tr')];
  }
  function shownTeamsA(): string[] {
    return rows().map((row) => row.querySelector('td.strong')?.textContent?.trim() ?? '');
  }
  function refresh(): void {
    fixture.detectChanges();
  }
  return { component: fixture.componentInstance, element, rows, shownTeamsA, refresh };
}

describe('TournamentMatchesTabComponent', () => {
  it('opens on the latest round, whatever the order the rounds come in', () => {
    const tab = setup([ROUND_2, ROUND_1]);

    expect(tab.shownTeamsA()).toContain('Équipe bye A');
    expect(tab.component.roundOptions().map((option) => option.label)).toEqual([
      'Tour 1',
      'Tour 2 · en cours',
    ]);
  });

  it('shows the picked round', () => {
    const tab = setup([ROUND_1, ROUND_2]);

    tab.component.onRoundChange('r1');
    tab.refresh();

    expect(tab.shownTeamsA()).toEqual(['Équipe m1 A']);
  });

  // Played or not, every match whose score is not validated yet; a bye never waits.
  it('the « non validés » filter keeps pending, ongoing and ended matches, not byes', () => {
    const tab = setup([ROUND_1, ROUND_2]);

    tab.component.onFilterChange('not_validated');
    tab.refresh();

    expect(tab.shownTeamsA()).toEqual(['Équipe pending A', 'Équipe ongoing A', 'Équipe ended A']);
    expect(tab.component.notValidatedCount()).toBe('3');
    expect(tab.component.validatedCount()).toBe('1');
    expect(tab.component.byeCount()).toBe('1');
  });

  it('shows the bye label once on the row of a bye', () => {
    const tab = setup([ROUND_2]);

    const byeRow = tab.rows().find((row) => row.textContent?.includes('Équipe bye A'));
    const occurrences = (byeRow?.textContent ?? '').split('Exempté (victoire)').length - 1;

    expect(occurrences).toBe(1);
  });

  // A draft tournament has no round yet.
  it('tells when no round has been launched yet', () => {
    const tab = setup([]);

    expect(tab.element.textContent).toContain('Aucun tour lancé pour le moment');
    expect(tab.rows()).toEqual([]);
  });

  it('tells when no match of the round matches the filter', () => {
    const tab = setup([ROUND_1]);

    tab.component.onFilterChange('bye');
    tab.refresh();

    expect(tab.element.querySelector('tbody .empty-row')?.textContent?.trim()).toBe(
      'Aucun match ne correspond à ce filtre.',
    );
  });
});
